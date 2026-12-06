import { createUser } from '../services/user.service.js';
import { appPool } from '../services/database.service.js';

/**
 * 
 * readInput is a helper function to read user input from the terminal, optionally hiding the input for sensitive data like passwords.
 * @param {string} prompt - The prompt message to display to the user.
 * @param {boolean} hidden - Whether to hide the input (for passwords).
 * @returns {Promise<string>} A promise that resolves with the user's input.
 * @throws {Error} Throws an error if the input cannot be read or if the operation is cancelled. 
 */
function readInput(prompt, hidden = false) {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    throw new Error('Run this command from an interactive terminal so the password can be entered securely.');
  }

  process.stdout.write(prompt);
  process.stdin.setEncoding('utf8');
  process.stdin.setRawMode(true);
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\r\n');
      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    };
    const onData = (input) => {
      for (const character of input) {
        if (character === '\u0003') {
          finish(new Error('Admin creation cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
          if (!hidden) {
            process.stdout.write('\b \b');
          }
          continue;
        }
        value += character;
        if (!hidden) {
          process.stdout.write(character);
        }
      }
    };

    process.stdin.on('data', onData);
  });
}

try {
  const email = await readInput('Admin email: ');
  const password = await readInput('Admin password (hidden): ', true);
  const user = await createUser({ email, password, role: 'ADMIN' });
  process.stdout.write(`Created administrator account for ${user.email}.\r\n`);
} catch (error) {
  process.stderr.write(`Could not create administrator: ${error.message}\r\n`);
  process.exitCode = 1;
} finally {
  await appPool.end();
}
