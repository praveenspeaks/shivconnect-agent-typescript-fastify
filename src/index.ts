/**
 * ShivConnect TypeScript Fastify Agent
 */

import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import OpenAI from 'openai';

// Configuration
const config = {
  port: parseInt(process.env.PORT || '8000', 10),
  agentId: process.env.AGENT_ID || 'unknown',
  openaiApiKey: process.env.OPENAI_API_KEY,
  groqApiKey: process.env.GROQ_API_KEY,
  model: process.env.MODEL || 'gpt-4o-mini',
  systemPrompt: process.env.SYSTEM_PROMPT || 'You are a helpful AI assistant.',
  llmProvider: process.env.LLM_PROVIDER || 'openai'
};

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: config.llmProvider === 'groq' ? config.groqApiKey : config.openaiApiKey,
  baseURL: config.llmProvider === 'groq' ? 'https://api.groq.com/openai/v1' : undefined
});

// Fastify instance
const fastify = Fastify({
  logger: true
});

// Register CORS
fastify.register(cors, {
  origin: true
});

// Schemas
const InvokeRequestSchema = z.object({
  message: z.string(),
  sessionId: z.string().default('default'),
  context: z.record(z.any()).default({})
});

// Health check
fastify.get('/health', async () => {
  return {
    status: 'healthy',
    agentId: config.agentId,
    version: '1.0.0',
    llmConfigured: !!openai.apiKey
  };
});

// Main invoke endpoint
fastify.post('/invoke', async (request, reply) => {
  const startTime = Date.now();
  
  try {
    const body = InvokeRequestSchema.parse(request.body);
    
    if (!openai.apiKey) {
      reply.status(503);
      return {
        error: 'LLM not configured',
        response: 'Sorry, the AI service is not configured.'
      };
    }
    
    // Call LLM
    const completion = await openai.chat.completions.create({
      model: config.model,
      messages: [
        { role: 'system', content: config.systemPrompt },
        { role: 'user', content: body.message }
      ],
      temperature: 0.7,
      max_tokens: 2048
    });
    
    const response = completion.choices[0]?.message?.content || 'No response';
    
    return {
      response,
      sessionId: body.sessionId,
      metadata: {
        processTime: (Date.now() - startTime) / 1000,
        agentId: config.agentId,
        model: config.model
      }
    };
    
  } catch (error) {
    fastify.log.error(error);
    reply.status(500);
    return {
      error: error instanceof Error ? error.message : 'Unknown error',
      response: 'Sorry, I encountered an error.'
    };
  }
});

// Start server
const start = async () => {
  try {
    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    fastify.log.info(`🚀 Agent ${config.agentId} running on port ${config.port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
