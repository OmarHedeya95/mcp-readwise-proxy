import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createMCPClient } from '@ai-sdk/mcp';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { generateText, stepCountIs } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8080;

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

/**
 * Query Readwise highlights via MCP
 * 
 * POST /query
 * Body: { query: string, accessToken: string, maxSteps?: number }
 * 
 * Returns: { answer: string, sources: Array<{ id, title, author, category, text, note }> }
 */
app.post('/query', async (req, res) => {
  const { query, accessToken, maxSteps = 5 } = req.body;

  if (!query) {
    return res.status(400).json({ error: 'Missing required field: query' });
  }

  if (!accessToken) {
    return res.status(400).json({ error: 'Missing required field: accessToken' });
  }

  let mcpClient = null;

  try {
    // Create MCP client with Readwise MCP server
    mcpClient = await createMCPClient({
      transport: new StdioClientTransport({
        command: 'npx',
        args: ['-y', '@readwise/readwise-mcp'],
        env: {
          ...process.env,
          ACCESS_TOKEN: accessToken,
        },
      }),
    });

    // Provide explicit Zod schema to fix validation bug with nested objects
    const tools = await mcpClient.tools({
      schemas: {
        search_readwise_highlights: {
          inputSchema: z.object({
            vector_search_term: z.string(),
            full_text_queries: z.array(
              z.object({
                field_name: z.enum([
                  'document_author',
                  'document_title',
                  'highlight_note',
                  'highlight_plaintext',
                  'highlight_tags',
                ]),
                search_term: z.string(),
              })
            ),
          }),
        },
      },
    });

    // Use AI to query Readwise via MCP tools
    const result = await generateText({
      model: openai('gpt-4.1-mini'),
      tools,
      stopWhen: stepCountIs(maxSteps),
      prompt: query,
    });

    console.log(result.text);
    //console.log(JSON.stringify(result.steps[0], null, 2));

    // Extract sources from tool results
    const sources = [];

    if (result.steps) {
      for (const step of result.steps) {
        if (step.toolResults) {
          console.log('toolResults:', JSON.stringify(step.toolResults, null, 2));
          for (const toolResult of step.toolResults) {
            if (toolResult.toolName === 'search_readwise_highlights') {
              try {
                // Extract the JSON string from the MCP result
                let jsonString = null;

                // MCP result format: toolResult.output.content[].text
                const content = toolResult.output?.content;
                if (Array.isArray(content)) {
                  const textContent = content.find((c) => c.type === 'text');
                  if (textContent?.text) {
                    jsonString = textContent.text;
                  }
                }

                if (jsonString) {
                  const highlights = JSON.parse(jsonString);

                  for (const item of highlights) {
                    const attrs = item.attributes || {};
                    sources.push({
                      id: item.id,
                      score: item.score,
                      title: attrs.document_title || '',
                      author: attrs.document_author || '',
                      category: attrs.document_category || '',
                      text: attrs.highlight_plaintext || '',
                      note: attrs.highlight_note || '',
                      tags: attrs.highlight_tags || [],
                      documentTags: attrs.document_tags || [],
                    });
                  }
                }
              } catch (parseError) {
                console.error('Failed to parse tool result:', parseError);
              }
            }
          }
        }
      }
    }

    // Dedupe sources by id
    const seen = new Set();
    const uniqueSources = sources.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });

    res.json({
      answer: result.text || 'No answer generated.',
      sources: uniqueSources,
    });
  } catch (error) {
    console.error('MCP query error:', error);
    res.status(500).json({
      error: error.message || 'Failed to query Readwise',
    });
  } finally {
    // Try to close, but don't fail if already closed
    if (mcpClient) {
      try {
        await mcpClient.close();
      } catch (closeError) {
        // Ignore close errors
      }
    }
  }
});

app.listen(PORT, () => {
  console.log(`MCP Readwise Proxy running on port ${PORT}`);
});
