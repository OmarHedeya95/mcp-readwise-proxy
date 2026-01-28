# MCP Readwise Proxy

HTTP proxy that exposes Readwise MCP server as a REST API.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` file:
   ```bash
   cp .env.example .env
   # Edit .env and add your OPENAI_API_KEY
   ```

3. Run the server:
   ```bash
   npm run dev
   ```

4. Test:
   ```bash
   curl -X POST http://localhost:8080/query \
     -H "Content-Type: application/json" \
     -d '{
       "query": "What did Paul Graham write about hackers?",
       "accessToken": "YOUR_READWISE_TOKEN"
     }'
   ```

## API

### POST /query

Query Readwise highlights using natural language.

**Request body:**
```json
{
  "query": "Your question here",
  "accessToken": "Your Readwise access token",
  "maxSteps": 5
}
```

**Response:**
```json
{
  "answer": "AI-generated answer based on your highlights",
  "sources": [
    {
      "id": 12345,
      "score": 0.95,
      "title": "Document Title",
      "author": "Author Name",
      "category": "articles",
      "text": "Highlight text...",
      "note": "Your note on this highlight",
      "tags": ["tag1", "tag2"]
    }
  ]
}
```

### GET /health

Health check endpoint.

## Deploy to GCP Cloud Run

1. Build and push Docker image:
   ```bash
   # Authenticate with GCP
   gcloud auth configure-docker

   # Build image
   docker build -t gcr.io/YOUR_PROJECT_ID/mcp-readwise-proxy .

   # Push to GCR
   docker push gcr.io/YOUR_PROJECT_ID/mcp-readwise-proxy
   ```

2. Deploy to Cloud Run:
   ```bash
   gcloud run deploy mcp-readwise-proxy \
     --image gcr.io/YOUR_PROJECT_ID/mcp-readwise-proxy \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --set-env-vars "OPENAI_API_KEY=sk-your-key"
   ```

3. Note the URL provided by Cloud Run (e.g., `https://mcp-readwise-proxy-xxx.run.app`)

## Security Notes

- The `accessToken` is passed per-request from the client
- Set `OPENAI_API_KEY` as an environment variable (not in the request)
- For production, consider adding authentication middleware
