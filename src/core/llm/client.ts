/**
 * LLM 客户端 - 兼容 OpenAI/GLM
 */

import OpenAI from 'openai';
import { getLLMApiKey, getConfig } from '../../config';
import logger from '../../utils/logger';

export class LLMClient {
  private client: OpenAI;
  private model: string;

  constructor() {
    const apiKey = getLLMApiKey();
    const config = getConfig().llm;

    this.client = new OpenAI({
      apiKey,
      baseURL: config.baseUrl || process.env.LLM_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4'
    });
    this.model = config.model;
  }

  /**
   * 发送消息
   */
  async sendMessage(userMessage: string, systemPrompt: string = ''): Promise<string> {
    try {
      logger.debug({ model: this.model }, 'Sending message to LLM');

      const response = await this.client.chat.completions.create({
        model: this.model,
        max_tokens: getConfig().llm.maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage }
        ]
      });

      const content = response.choices[0]?.message?.content;
      if (content) {
        return content;
      }

      throw new Error('Empty response from LLM API');
    } catch (error) {
      logger.error({ error: (error as Error).message }, 'Failed to send message to LLM');
      throw error;
    }
  }

  /**
   * 发送结构化消息并期望 JSON 响应
   */
  async sendJsonMessage<T>(userMessage: string, systemPrompt: string): Promise<T> {
    const response = await this.sendMessage(userMessage, systemPrompt);

    // 尝试解析 JSON，处理可能的 markdown 代码块
    let jsonStr = response.trim();
    jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/^```\s*/, '').replace(/\s*```$/, '');

    try {
      return JSON.parse(jsonStr) as T;
    } catch (error) {
      logger.error({ response: String(response) }, 'Failed to parse JSON response');
      throw new Error('Invalid JSON response from LLM API');
    }
  }

  /**
   * 流式发送消息
   */
  async *streamMessage(userMessage: string, systemPrompt: string = ''): AsyncGenerator<string> {
    try {
      const stream = await this.client.chat.completions.create({
        model: this.model,
        max_tokens: getConfig().llm.maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage }
        ],
        stream: true
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          yield content;
        }
      }
    } catch (error) {
      logger.error({ error: (error as Error).message }, 'Failed to stream message from LLM');
      throw error;
    }
  }
}

// 单例配置实例
let llmClientInstance: LLMClient | null = null;

export function getLLMClient(): LLMClient {
  if (!llmClientInstance) {
    llmClientInstance = new LLMClient();
  }
  return llmClientInstance;
}
