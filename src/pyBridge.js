/**
 * pyBridge.js
 *
 * Thin wrapper around `child_process` that invokes the Python date-diff
 * script and returns a promise resolving to the parsed JSON output.
 *
 * This is the piece the tests exercise to prove Node can successfully call
 * out to Python and receive a structured result.
 */

const { spawn } = require('node:child_process');
const path = require('node:path');

const SCRIPT_PATH = path.join(__dirname, 'date_diff.py');
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3';

/**
 * Call the Python script with two ISO-8601 date strings and resolve with the
 * parsed diff object. Rejects on non-zero exit, stderr-only errors, or if the
 * script emits an `error` field.
 *
 * @param {string} a - ISO-8601 timestamp
 * @param {string} b - ISO-8601 timestamp
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<object>}
 */
function callPythonDiff(a, b, opts = {}) {
  const { timeoutMs = 10_000 } = opts;
  const payload = JSON.stringify({ a, b });

  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON_BIN, [SCRIPT_PATH, payload], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`python script timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()));

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      // Try to parse stdout regardless of exit code — the script always
      // writes a JSON document, using an `error` field for failures.
      let parsed;
      try {
        parsed = JSON.parse(stdout);
      } catch (_) {
        parsed = null;
      }
      if (parsed && parsed.error) {
        return reject(new Error(`python error: ${parsed.error}`));
      }
      if (code !== 0) {
        return reject(
          new Error(
            `python exited with code ${code}: ${stderr || stdout || '<no output>'}`
          )
        );
      }
      if (parsed == null) {
        return reject(
          new Error(
            `failed to parse python stdout as JSON.\nstdout=${stdout}\nstderr=${stderr}`
          )
        );
      }
      resolve(parsed);
    });
  });
}

module.exports = { callPythonDiff };
