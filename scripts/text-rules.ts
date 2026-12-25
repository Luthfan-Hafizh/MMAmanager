// What makes a text unreadable, whoever wrote it: a blank where a value belongs, a doubled word, "a"
// before a vowel, "1 fights". Shared by the robot (check-robot.ts) and the conversations' check
// (check-story.ts).

const REPEAT_OK = /\b(had had|that that|da da|bang bang|do do|knock knock|win win|blah blah|johnny johnny|sing sing|walla walla|so so|bye bye|no no|very very)\b/i;

/** What's wrong with a text, if anything: the rule and the words around it. `from` says where it was shown. */
export function faultsIn(text: string, from = ""): [string, string][] {
  const out: [string, string][] = [];
  const bad = (rule: string, m: RegExpMatchArray | null) => {
    if (!m) return;
    const i = m.index ?? 0;
    out.push([rule, `…${text.slice(Math.max(0, i - 50), i + m[0].length + 40)}…`]);
  };
  // Letters with marks are letters too: "Peña is" has no "a" in it, nor "Erdoğan by" an "an".
  bad("a name begun with a small letter", text.match(/(?<![\p{L}\d])\p{Ll}\p{Lu}{2,}/u)); // "uFC", "kSW"
  bad("a blank where a value belongs", text.match(/undefined|\bNaN\b|\[object|Infinity|\bnull\b/));
  bad("an unfilled name", text.match(/\{[a-zA-Z]+\}|\$\{/));
  // A number nobody rounded: "21.084188 years old".
  bad("a number nobody rounded", text.match(/(?<![\d.])\d+\.\d{3,}(?!\d*[.\d])/));
  bad("two spaces", text.match(/\S {2,}\S/));
  bad("a space before a stop or a comma", text.match(/[\p{L}\d] [,.;!?](?!\.|\d)/u));
  bad("a doubled stop or comma", text.match(/(?<!\.)\.\.(?!\.)|,,|;;|,\.|(?<!\b(?:Co|Jr|Sr|Inc|St|etc|vs|[A-Z]))\.,|\?\.|!\.(?!\w)/));
  bad("no space after a stop", text.match(/\p{Ll}{2}\.\p{Lu}\p{Ll}/u));
  bad("a doubled word", REPEAT_OK.test(text) ? null : text.match(/(?<![\p{L}-])(\p{Ll}{2,}) \1(?!\p{L})/u));
  bad("\"a\" before a vowel", text.match(/(?<![\p{L}\d'’]|Plan )[Aa] (?:[aei](?!u)\p{Ll}+|o(?!ne\b|nce\b|ne-)\p{Ll}+|u(?!ni|nanim|s[ae]|ti|fc|til|k\b|su)\p{Ll}+|8\b(?![-–]\d)|8[-th%.]|11\b(?![-–]\d)|18\b|8\d)/u));
  // "An" with a capital only where a sentence starts: An is a surname too.
  bad("\"an\" before a consonant", text.match(/(?:(?<![\p{L}\d'’])an|(?:^|[.!?:“"] ?)An) (?:[bcdfgjklmnpqrstvwxyz]\p{Ll}+|uni[a-z]+|one\b|once\b|[1-79]\b|1[02-79]\b|UFC\b|h(?!our|onest|onou?r|eir)\p{Ll}+)/u));
  bad("one of many", text.match(/(?<![\d.,/:'–-])\b1 (?:fights|wins|losses|weeks|days|months|years|rounds|points|defences|takedowns|strikes|finishes|knockouts|submissions|cards|belts|messages|clients)\b/));
  bad("an action's name shown", text.match(/\b(?:life|tw|chapter|media|weight|order|reign|home|xs|gp|rtu|champ|cwa|tix|booth|wx|pb|circle|arc|mate|coach|poach|raise|fly|moveup|belts|sbelt|callout|mic|verdict|gym|ifw|scholar|tempt|tryout|farewell|miss|oppmiss|faceoff|press|trip|brain|reinvent|charity|exh):[a-z]/));
  bad("no capital at the start", /subject|news/.test(from) ? text.match(/^[a-z](?!l-|u\b)/) : null);
  // A part put after a full stop with its small letter: "(a contract). a contract offer." (Somebody who writes all of it small means to.)
  bad("a sentence that starts small", /^\p{Ll}/u.test(text) ? null : text.match(/(?<!\b(?:vs|Jr|Sr|St|No|Co|Inc|etc|[ap]\.m))(?<!\.)[.!?] (?=\p{Ll})/u));
  // A country by its code: "the next card in GB".
  bad("a country's code instead of its name", text.match(/\b(?:in|from) (?!DR\b|KO\b|PR\b|TV\b|OT\b|US\b|UK\b|MMA\b)[A-Z]{2}(?![A-Z\w-])/));
  bad("a name said twice", text.match(/(?<!\p{L})(\p{Lu}\p{Ll}{2,} \p{Lu}\p{Ll}{2,}) \1(?!\p{L})/u));
  return out;
}
