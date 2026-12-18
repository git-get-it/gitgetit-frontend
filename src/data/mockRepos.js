export const API_KEY_OPTIONS = [
  { value: 'none', label: 'None — use default community triage' },
  { value: 'openai', label: 'OpenAI GPT-4o (sk-proj-•••89a)' },
  { value: 'anthropic', label: 'Anthropic Claude 3.7 Sonnet (sk-ant-•••41c)' },
  { value: 'gemini', label: 'Google Gemini 2.5 Pro (AIza•••7f2)' },
  { value: 'ollama', label: 'Ollama (Local — llama3.3)' },
  { value: 'openrouter', label: 'OpenRouter (sk-or-•••92b)' },
];

export const EMBEDDING_MODEL_OPTIONS = [
  { value: 'same', label: 'Use same model as main' },
  { value: 'openai', label: 'OpenAI (text-embedding-3-large)' },
  { value: 'anthropic', label: 'Anthropic / Voyage (voyage-3-large)' },
  { value: 'gemini', label: 'Google Gemini (text-embedding-004)' },
  { value: 'ollama', label: 'Ollama (Local — nomic-embed-text)' },
  { value: 'openrouter', label: 'OpenRouter (openai/text-embedding-3-small)' },
];

export const CATEGORY_META = {
  memory: {
    id: 'memory',
    label: 'Memory & GPU OOM',
    shortLabel: 'Memory & GPU',
    barClass: 'bg-error',
    dotClass: 'bg-error',
    textClass: 'text-error',
  },
  auth: {
    id: 'auth',
    label: 'Auth & Tokens',
    shortLabel: 'Auth & Tokens',
    barClass: 'bg-primary',
    dotClass: 'bg-primary',
    textClass: 'text-primary',
  },
  serialization: {
    id: 'serialization',
    label: 'Serialization',
    shortLabel: 'Serialization',
    barClass: 'bg-secondary',
    dotClass: 'bg-secondary',
    textClass: 'text-secondary',
  },
  docs: {
    id: 'docs',
    label: 'Docs & CLI',
    shortLabel: 'Docs & CLI',
    barClass: 'bg-success',
    dotClass: 'bg-success',
    textClass: 'text-success',
  },
};

export const REPOSITORIES = {
  'langchain-ai/langchain': {
    id: 'langchain-ai/langchain',
    name: 'langchain-ai/langchain',
    displayCount: 42,
    releaseTarget: 'v0.3.14',
    summaryDigest:
      'Auto-triage grouped 42 recent reports: 38% stem from streaming memory & GPU OOM, 26% from auth token expiry, and 21% from schema serialization.',
    categoryWeights: {
      memory: 38,
      auth: 26,
      serialization: 21,
      docs: 15,
    },
    issues: [
      {
        id: 4821,
        title: 'Memory leak in streaming token chunker during long-context batching',
        status: 'unresolved',
        priority: 'critical',
        category: 'memory',
        age: '2h ago',
        commentsCount: 14,
        author: 'alex-kovalenko',
        labels: ['bug', 'memory-leak', 'release-blocker'],
        summary:
          'Retained generator references prevent GC cleanup after 128k token streams; reproduced on Python 3.12.',
        rootCause: 'Unclosed async chunker iterator holds buffer frame in memory.',
        recommendedAction: 'Wrap iterator in contextlib.closing.',
        description:
          'When streaming responses above 128k tokens with batch_size >= 8, RSS memory grows ~180MB per request and is never reclaimed by gc.collect(). Profiling with tracemalloc points to AsyncTokenChunker.__aiter__ keeping a strong reference to the underlying httpx stream buffer.',
        reproSteps: [
          'Initialize ChatOpenAI with streaming=True and max_tokens=131072.',
          'Run 20 concurrent astream() calls inside an asyncio.TaskGroup.',
          'Observe RSS climbing from 420MB to 3.9GB without dropping after completion.',
        ],
        comments: [
          {
            author: 'maya-chen',
            time: '1h ago',
            body: 'Confirmed on Python 3.12.4. Closing the async generator explicitly in finally drops RSS back to baseline.',
          },
          {
            author: 'triage-bot',
            time: '45m ago',
            body: 'Auto-triage: Flagged as release blocker for v0.3.14 (14 user reports linked).',
          },
        ],
      },
      {
        id: 4819,
        title: 'OAuth2 callback handler throws unhandled TypeError on empty state parameter',
        status: 'unresolved',
        priority: 'critical',
        category: 'auth',
        age: '5h ago',
        commentsCount: 9,
        author: 'priya-nair',
        labels: ['bug', 'security', 'oauth2', 'release-blocker'],
        summary:
          'Missing null-guard in token exchange middleware causes 500 crash for enterprise SSO callbacks.',
        rootCause: 'state.split() invoked before checking query param presence.',
        recommendedAction: 'Return 400 Bad Request when state is absent.',
        description:
          'Enterprise IdPs configured without state passthrough hit /auth/callback without ?state=. The middleware calls req.query.state.split(":")[0], raising TypeError: Cannot read properties of undefined.',
        reproSteps: [
          'Send GET /auth/callback?code=sample_auth_code with no state query param.',
          'Middleware crashes with HTTP 500 instead of returning 400.',
        ],
        comments: [
          {
            author: 'sec-team',
            time: '3h ago',
            body: 'Also verify CSRF nonce validation rejects empty strings, not just undefined.',
          },
        ],
      },
      {
        id: 4814,
        title: 'Pydantic v2 nested union types drop discriminator field in tool-call schema',
        status: 'unresolved',
        priority: 'normal',
        category: 'serialization',
        age: '1d ago',
        commentsCount: 6,
        author: 'j-lindqvist',
        labels: ['serialization', 'pydantic-v2'],
        summary:
          'Affects structured output extraction when nested models share literal keys; workaround documented.',
        rootCause: 'JSON schema dereferencer flattens union discriminators.',
        recommendedAction: 'Preserve $defs discriminator key on export.',
        description:
          'When using with_structured_output() on a DiscriminatedUnion containing nested BaseModel subclasses, the exported JSON schema omits the discriminator mapping, causing tool-call validation failures.',
        reproSteps: [
          'Define Union[ActionA, ActionB] with Field(discriminator="type").',
          'Pass to llm.with_structured_output().',
          'Inspect generated JSON schema: discriminator object is stripped.',
        ],
        comments: [
          {
            author: 'maya-chen',
            time: '18h ago',
            body: 'Workaround: pass method="json_mode" until schema dereferencer patch lands.',
          },
        ],
      },
      {
        id: 4809,
        title: 'CLI `--dry-run` flag still writes cache metadata to local `.triage` directory',
        status: 'unresolved',
        priority: 'normal',
        category: 'docs',
        age: '2d ago',
        commentsCount: 3,
        author: 'samir-patel',
        labels: ['cli', 'good-first-issue'],
        summary:
          'Low-severity filesystem side effect during dry runs; good candidate for first-time contributor PR.',
        rootCause: 'Cache writer runs before dry-run guard check.',
        recommendedAction: 'Skip disk write when dry_run=True.',
        description:
          'Running `triage-cli scan --dry-run` prints the expected plan to stdout but still creates `.triage/cache.json` in the working directory.',
        reproSteps: [
          'Run `triage-cli scan --repo langchain-ai/langchain --dry-run` in a clean folder.',
          'Run `ls -la` and observe `.triage/cache.json` was created.',
        ],
        comments: [
          {
            author: 'samir-patel',
            time: '1d ago',
            body: 'Happy to open a PR for this if nobody has claimed it yet.',
          },
        ],
      },
      {
        id: 4798,
        title: 'Rate-limit retry backoff ignores `Retry-After` header on GitHub Enterprise 429',
        status: 'resolved',
        priority: 'normal',
        category: 'auth',
        age: 'Closed 3d ago',
        commentsCount: 8,
        author: 'elena-rostova',
        labels: ['resolved', 'rate-limit', 'ghe'],
        summary:
          'Resolved via PR #4802: Added header-aware exponential backoff with jitter across REST and GraphQL clients.',
        rootCause: 'Static retry timer ignored GHE Retry-After seconds.',
        recommendedAction: 'Merged in v0.3.13; tests passing.',
        description:
          'GitHub Enterprise appliances return HTTP 429 with `Retry-After: 45`. The previous retry loop used a fixed 2s backoff, exhausting all 5 retries in 10 seconds.',
        reproSteps: [
          'Mock 429 response with Retry-After: 10.',
          'Observe client respects header delay before retrying.',
        ],
        comments: [
          {
            author: 'maya-chen',
            time: '3d ago',
            body: 'PR #4802 merged into main and backported to v0.3.13.',
          },
        ],
      },
      {
        id: 4785,
        title: 'Async callback tracer drops nested span metadata when `asyncio.gather` cancels',
        status: 'resolved',
        priority: 'normal',
        category: 'serialization',
        age: 'Closed 5d ago',
        commentsCount: 11,
        author: 'david-kim',
        labels: ['resolved', 'tracing', 'async'],
        summary:
          'Resolved via PR #4791: ContextVar propagation preserved inside cancellation cleanup hooks.',
        rootCause: 'Task cancellation cleared parent ContextVar token.',
        recommendedAction: 'Merged in v0.3.12; regression verified.',
        description:
          'When one sibling task in asyncio.gather raised an exception, cancelled sibling tracers lost their parent run_id ContextVar, producing orphaned spans.',
        reproSteps: [
          'Run two parallel chains under asyncio.gather where one raises ValueError.',
          'Verify CancelledError handler still logs parent_run_id.',
        ],
        comments: [
          {
            author: 'david-kim',
            time: '5d ago',
            body: 'Verified in production telemetry—zero orphaned spans since v0.3.12.',
          },
        ],
      },
    ],
  },
  'vllm-project/vllm': {
    id: 'vllm-project/vllm',
    name: 'vllm-project/vllm',
    displayCount: 28,
    releaseTarget: 'v0.7.2',
    summaryDigest:
      'Auto-triage grouped 28 recent reports: 52% stem from KV-cache GPU OOM, 18% from token auth, 19% from tensor serialization, and 11% from CLI flags.',
    categoryWeights: {
      memory: 52,
      auth: 18,
      serialization: 19,
      docs: 11,
    },
    issues: [
      {
        id: 9104,
        title: 'PagedAttention KV-cache fragmentation triggers CUDA OOM on mixed 32k/4k batches',
        status: 'unresolved',
        priority: 'critical',
        category: 'memory',
        age: '1h ago',
        commentsCount: 19,
        author: 'chen-wei',
        labels: ['bug', 'cuda-oom', 'release-blocker'],
        summary:
          'Block table allocator fails to coalesce freed 16-token blocks when long prompts preempt short ones.',
        rootCause: 'Free-list fragmentation prevents contiguous physical block allocation.',
        recommendedAction: 'Enable block compaction pass on preemption.',
        description:
          'Under mixed workload (80% 4k prompts, 20% 32k prompts) on 8xH100, GPU utilization stays at 68% while requests fail with OutOfMemoryError.',
        reproSteps: [
          'Start vLLM server with --gpu-memory-utilization 0.90 --max-model-len 32768.',
          'Send interleaved 4k and 32k requests at 40 RPS.',
        ],
        comments: [
          {
            author: 'gpu-ops',
            time: '40m ago',
            body: 'Reproduced on CUDA 12.4. Compaction prototype reduces fragmentation by 41%.',
          },
        ],
      },
      {
        id: 9098,
        title: 'API key bearer check fails silently when `VLLM_API_KEY` contains trailing newline',
        status: 'unresolved',
        priority: 'normal',
        category: 'auth',
        age: '6h ago',
        commentsCount: 4,
        author: 'nina-k',
        labels: ['auth', 'config'],
        summary:
          'Kubernetes secret mounts with trailing newline cause every /v1/chat/completions request to return 401.',
        rootCause: 'Env var comparison does not strip whitespace.',
        recommendedAction: 'Call .strip() when loading VLLM_API_KEY.',
        description:
          'Mounting VLLM_API_KEY from a k8s Secret file appends \\n, causing constant-time token comparison to reject valid client headers.',
        reproSteps: ['Export VLLM_API_KEY="secret\\n"', 'Call /v1/models with Bearer secret -> 401.'],
        comments: [],
      },
      {
        id: 9087,
        title: 'Safetensors sharded checkpoint loader hangs on NFS when rank 0 finishes early',
        status: 'unresolved',
        priority: 'normal',
        category: 'serialization',
        age: '1d ago',
        commentsCount: 7,
        author: 'm-torres',
        labels: ['distributed', 'safetensors'],
        summary:
          'NCCL barrier timeout occurs if rank 0 completes weight deserialization 30s ahead of rank 7.',
        rootCause: 'Missing heartbeat during mmap page fault loop.',
        recommendedAction: 'Increase dist init timeout or stream shards asynchronously.',
        description:
          'Loading 70B FP8 weights over shared NFS stalls at dist.barrier() when workers experience uneven page-cache warmness.',
        reproSteps: ['Launch TP=8 on cold NFS mount.', 'Observe NCCL watchdog timeout after 600s.'],
        comments: [],
      },
      {
        id: 9071,
        title: '`--enable-chunked-prefill` docs omit incompatibility with speculative decoding',
        status: 'resolved',
        priority: 'normal',
        category: 'docs',
        age: 'Closed 2d ago',
        commentsCount: 5,
        author: 'maya-chen',
        labels: ['docs', 'resolved'],
        summary:
          'Resolved via PR #9075: Added startup validation warning and updated CLI reference.',
        rootCause: 'CLI accepted conflicting flags without warning.',
        recommendedAction: 'Merged in v0.7.1.',
        description: 'Users combining --enable-chunked-prefill and --speculative-model hit cryptic assertion errors.',
        reproSteps: ['Pass both flags to vllm serve.'],
        comments: [],
      },
    ],
  },
  'maya-chen/tokenizer-rs': {
    id: 'maya-chen/tokenizer-rs',
    name: 'maya-chen/tokenizer-rs',
    displayCount: 17,
    releaseTarget: 'v0.4.0',
    summaryDigest:
      'Auto-triage grouped 17 recent reports: 24% stem from arena memory growth, 12% from HuggingFace token headers, 41% from BPE JSON serialization, and 23% from CLI docs.',
    categoryWeights: {
      memory: 24,
      auth: 12,
      serialization: 41,
      docs: 23,
    },
    issues: [
      {
        id: 312,
        title: 'BPE merge table deserializer panics on surrogate-pair UTF-8 sequences',
        status: 'unresolved',
        priority: 'critical',
        category: 'serialization',
        age: '4h ago',
        commentsCount: 5,
        author: 'maya-chen',
        labels: ['bug', 'unicode', 'release-blocker'],
        summary:
          'Malformed emoji pairs in custom vocab.json trigger unwrap() panic instead of returning Serde error.',
        rootCause: 'Direct slice indexing into byte-level merge pair.',
        recommendedAction: 'Use str::from_utf8_lossy or propagate Result.',
        description:
          'Loading community-trained tokenizers with partial UTF-8 byte merges panics at src/bpe/vocab.rs:142.',
        reproSteps: ['Load vocab.json containing isolated 0xF0 byte.', 'Observe panic in Vocab::from_reader.'],
        comments: [],
      },
      {
        id: 308,
        title: 'Arena allocator retains scratch buffers across batch encode_batch() calls',
        status: 'unresolved',
        priority: 'normal',
        category: 'memory',
        age: '1d ago',
        commentsCount: 3,
        author: 'rustacean-99',
        labels: ['performance', 'memory'],
        summary:
          'Thread-local bumpalo arena never resets capacity after outlier 1MB document.',
        rootCause: 'Arena::reset() keeps high-water-mark chunk allocated.',
        recommendedAction: 'Shrink arena if capacity > 4MB.',
        description: 'Long-running worker processes spike to 1.2GB RSS after a single large document.',
        reproSteps: ['Encode one 1MB string, then 1000 short strings.'],
        comments: [],
      },
      {
        id: 301,
        title: 'Support `HF_TOKEN` env var fallback when downloading gated hub tokenizers',
        status: 'resolved',
        priority: 'normal',
        category: 'auth',
        age: 'Closed 4d ago',
        commentsCount: 4,
        author: 'maya-chen',
        labels: ['enhancement', 'resolved'],
        summary:
          'Resolved via PR #304: Added HF_TOKEN and HUGGING_FACE_HUB_TOKEN header injection.',
        rootCause: 'Only explicit token argument was forwarded to reqwest.',
        recommendedAction: 'Merged in v0.3.9.',
        description: 'Gated Llama-3 tokenizer downloads returned 401 even with HF_TOKEN set.',
        reproSteps: ['Set HF_TOKEN and call Tokenizer::from_pretrained("meta-llama/...").'],
        comments: [],
      },
      {
        id: 295,
        title: 'Add `--json` output flag to `tokenizer bench` subcommand',
        status: 'resolved',
        priority: 'normal',
        category: 'docs',
        age: 'Closed 6d ago',
        commentsCount: 2,
        author: 'k-tanaka',
        labels: ['cli', 'resolved'],
        summary:
          'Resolved via PR #299: Emits structured throughput and p99 latency metrics for CI.',
        rootCause: 'Benchmarks only printed human-readable table.',
        recommendedAction: 'Merged in v0.3.9.',
        description: 'Allows CI pipelines to track tokens/sec regressions automatically.',
        reproSteps: ['Run `tokenizer bench --json`.'],
        comments: [],
      },
    ],
  },
};
