/**
 * npm run setup → asks for your Steam Web API key without echoing it and saves
 * it to .env.local (git-ignored). The key never goes anywhere else.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

async function main() {
  console.log('Clave de la Steam Web API: https://steamcommunity.com/dev/apikey');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const io = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  let muted = false;
  io._writeToOutput = (s) => { if (!muted) io.output.write(s); else if (s.includes('\n')) io.output.write('\n'); };
  const answer = await new Promise<string>((resolve) => {
    rl.question('Pegala acá (no se va a ver) y apretá Enter: ', resolve);
    muted = true;
  });
  rl.close();
  const key = answer.trim();
  if (!/^[0-9A-Fa-f]{32}$/.test(key)) throw new Error('Esa clave no tiene el formato correcto (32 caracteres hexadecimales).');
  const file = path.join(process.cwd(), '.env.local');
  const prev = await fs.readFile(file, 'utf8').catch(() => '');
  const rest = prev.split(/\r?\n/).filter((l) => l && !l.startsWith('STEAM_API_KEY='));
  await fs.writeFile(file, [...rest, `STEAM_API_KEY=${key}`].join('\n') + '\n', { mode: 0o600 });
  console.log('Listo: guardada en .env.local (solo en esta PC). Reiniciá «npm run dev» si estaba corriendo.');
}

main().catch((err: unknown) => {
  console.error(`Error: ${(err as Error).message}`);
  process.exit(1);
});
