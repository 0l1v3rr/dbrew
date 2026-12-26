const lower = "abcdefghijklmnopqrstuvwxyz";
const upper = lower.toUpperCase();
const digits = "0123456789";
// The one symbol that needs no escaping in a URL, a shell or a .env file. Servers with a password
// policy ask for one.
const symbol = "_";
const alphabet = lower + upper + digits + symbol;
const LENGTH = 24;

function randomCharacter(): string {
  // Bytes past the last whole run of the alphabet would make its first characters more likely.
  const limit = 256 - (256 % alphabet.length);
  for (;;) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte !== undefined && byte < limit) {
      return alphabet.charAt(byte % alphabet.length);
    }
  }
}

/** A random password with letters of both cases, digits and an underscore. */
export function generatePassword(): string {
  for (;;) {
    const password = Array.from({ length: LENGTH }, randomCharacter).join("");
    const complete = [lower, upper, digits, symbol].every((kind) =>
      Array.from(kind).some((character) => password.includes(character)),
    );
    if (complete) {
      return password;
    }
  }
}
