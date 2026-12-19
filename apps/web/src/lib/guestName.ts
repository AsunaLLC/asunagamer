// Keep these in order: old profiles and challenge links use the same ID-based name.
const adjectives = [
  "Sleepy", "Velvet", "Zoomie", "Biscuit", "Cozy", "Sunny", "Curious", "Fluffy", "Tiny", "Snug",
  "Fuzzy", "Bouncy", "Brave", "Gentle", "Merry", "Silly", "Soft", "Nimble", "Chirpy", "Proud",
  "Drowsy", "Dainty", "Toasty", "Frosty", "Playful", "Happy", "Breezy", "Lucky", "Dreamy", "Quiet",
  "Peppy", "Snoozy", "Wiggly", "Misty", "Chilly", "Starry", "Silky", "Dapper", "Zippy", "Jolly",
  "Dusty", "Golden", "Snowy", "Rusty", "Honey", "Peachy", "Plucky", "Furry", "Clever", "Spry",
];

const nouns = [
  "Beans", "Whisker", "Paws", "Loaf", "Tabby", "Kitten", "Purr", "Mittens", "Tails", "Tuxedo",
  "Calico", "Pounce", "Meow", "Kitty", "Tortie", "Chirp", "Catnap", "Boots", "Patches", "Puff",
  "Mews", "Fluff", "Socks", "Nose", "Fuzz", "Tuft", "Stripe", "Claws", "Purrs", "Spots",
  "Cat", "Bell", "Mouse", "Yarn", "Tuna", "Nibble", "Kibble", "Pawpad", "Catnip", "Napper",
  "Pawsies", "Cuddles", "Furball", "Snuggle", "Bobtail", "Lynx", "Tiger", "Cub", "Panther", "Puma",
];

export function guestName(id: string): string {
  // Use the other end of the UUID from the avatar, so any cat can have any name.
  const seed = parseInt(id.slice(-8), 16);
  return `${adjectives[seed % adjectives.length]} ${nouns[Math.floor(seed / adjectives.length) % nouns.length]}`;
}
