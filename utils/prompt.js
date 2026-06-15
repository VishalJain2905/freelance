import readline from "readline";

export function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export async function askRequired(question, label = "Value") {
  let value = "";
  while (!value) {
    value = await ask(question);
    if (!value) {
      console.log(`\n⚠️  ${label} cannot be empty. Please try again.\n`);
    }
  }
  return value;
}
