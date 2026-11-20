import readline from 'node:readline';
const input = readline.createInterface({ input: process.stdin });
input.on('line', (line) => {
  const args = process.argv.slice(2);
  const toolsIndex = args.indexOf('--tools');
  const modelIndex = args.indexOf('--model');
  const inputFormatIndex = args.indexOf('--input-format');
  const outputFormatIndex = args.indexOf('--output-format');
  const secureInvocation = args.includes('--print') && args[inputFormatIndex + 1] === 'stream-json' && args[outputFormatIndex + 1] === 'stream-json' && args[toolsIndex + 1] === '' && args[modelIndex + 1] === 'hy3' && args.includes('--append-system-prompt') && !args.some((arg) => /dangerously-skip-permissions|(^|-)y$/.test(arg));
  const request = JSON.parse(line);
  const parts = request?.message?.content || [];
  const hasImage = parts.some((part) => part?.type === 'image' && part?.source?.type === 'base64');
  process.stdout.write(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'fixture-session' }) + '\n');
  process.stdout.write(JSON.stringify({ type: 'user', message: request.message }) + '\n');
  process.stdout.write(JSON.stringify({
    type: 'result',
    subtype: 'success',
    is_error: !secureInvocation,
    result: secureInvocation ? (hasImage ? 'CodeBuddy fixture response with image' : 'CodeBuddy fixture response') : 'unsafe or incomplete CLI arguments',
    usage: { input_tokens: 31, output_tokens: 8 },
    _meta: {
      'codebuddy.ai/turnUsage': {
        kind: 'snapshot',
        total: { inputTokens: 31, outputTokens: 8, credits: 2.5, creditStatus: 'confirmed' },
        stages: [{ model: 'fixture-model' }],
      },
    },
  }) + '\n');
  input.close();
});
