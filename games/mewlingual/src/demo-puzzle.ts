/** The intro's own made-up language (never a real day's). DOM-free, so the tests can check it too. */
import type { Puzzle } from "./language";

export const DEMO_PUZZLE: Puzzle = {
  "words": [
    {
      "kind": "noun",
      "cat": "purr",
      "en": "cat",
      "plural": "cats"
    },
    {
      "kind": "noun",
      "cat": "yowl",
      "en": "fox",
      "plural": "foxes"
    },
    {
      "kind": "noun",
      "cat": "nib",
      "en": "mouse",
      "plural": "mice"
    },
    {
      "kind": "noun",
      "cat": "tuft",
      "en": "yarn ball",
      "plural": "yarn balls"
    },
    {
      "kind": "verb",
      "cat": "chomp",
      "en": "eat",
      "s": "eats",
      "past": "ate",
      "object": true
    },
    {
      "kind": "verb",
      "cat": "baps",
      "en": "swat",
      "s": "swats",
      "past": "swatted",
      "object": true
    },
    {
      "kind": "verb",
      "cat": "snoz",
      "en": "nap",
      "s": "naps",
      "past": "napped",
      "object": false
    },
    {
      "kind": "adj",
      "cat": "flim",
      "en": "tiny"
    },
    {
      "kind": "adj",
      "cat": "grum",
      "en": "grumpy"
    }
  ],
  "grammar": {
    "order": "SOV",
    "adjective": "after",
    "plural": "zi",
    "past": "pa",
    "subject": null,
    "object": "ko",
    "not": "nuh",
    "notSide": "after",
    "my": "meo",
    "mySide": "before"
  },
  "examples": [
    {
      "subject": {
        "noun": "tuft"
      },
      "verb": "snoz",
      "past": true,
      "not": true
    },
    {
      "subject": {
        "noun": "purr"
      },
      "verb": "baps",
      "object": {
        "noun": "yowl",
        "adj": "flim"
      },
      "past": true
    },
    {
      "subject": {
        "noun": "purr",
        "plural": true,
        "adj": "grum"
      },
      "verb": "chomp",
      "object": {
        "noun": "yowl",
        "plural": true,
        "adj": "flim"
      }
    },
    {
      "subject": {
        "noun": "tuft",
        "plural": true,
        "adj": "grum"
      },
      "verb": "baps",
      "object": {
        "noun": "yowl"
      },
      "not": true
    },
    {
      "subject": {
        "noun": "purr"
      },
      "verb": "chomp",
      "object": {
        "noun": "yowl"
      },
      "not": true
    }
  ],
  "targets": [
    {
      "subject": {
        "noun": "tuft"
      },
      "verb": "baps",
      "object": {
        "noun": "purr",
        "plural": true,
        "adj": "grum"
      },
      "past": true
    },
    {
      "subject": {
        "noun": "tuft",
        "adj": "grum"
      },
      "verb": "baps",
      "object": {
        "noun": "purr"
      },
      "not": true
    },
    {
      "subject": {
        "noun": "tuft"
      },
      "verb": "baps",
      "object": {
        "noun": "purr",
        "plural": true
      }
    },
    {
      "subject": {
        "noun": "yowl",
        "plural": true,
        "adj": "flim"
      },
      "verb": "baps",
      "object": {
        "noun": "purr",
        "plural": true,
        "adj": "grum"
      }
    }
  ],
  "decoys": [
    "nib",
    "chomp",
    "rya",
    "-se"
  ]
};
