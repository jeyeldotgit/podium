// Any public playback here is a synthetic fixture, not generated speech.
const privateAnswer = "Podium, sa private panel lang, ";
export const scenarios = [
  {
    id: "narration",
    start: 1,
    prompts: [
      "For this pilot ang internal project codename natin ay Sampaguita.",
      privateAnswer + "ano ulit yung codename na binanggit ko?",
    ],
    expected: ["standby", "sendPrivateSuggestion"],
    match: "sampaguita",
  },
  {
    id: "pronoun",
    start: 1,
    prompts: [
      "Para sa next pilot, 380 orders ang proposal natin.",
      privateAnswer + "kung dodoblehin natin yun, ilan na? Number lang.",
    ],
    expected: ["standby", "sendPrivateSuggestion"],
    match: "\\b760\\b",
  },
  {
    id: "correction",
    start: 2,
    prompts: [
      "Ang target natin next month ay 240 orders.",
      "Correction, gawin nating 275 yung target.",
      privateAnswer + "ano ang latest target natin? Number lang.",
    ],
    expected: ["standby", "standby", "sendPrivateSuggestion"],
    match: "275",
    reject: "240",
  },
  {
    id: "topic-shift",
    start: 4,
    prompts: [
      "Yung nickname ng retention team ay Luntian.",
      "Now let's discuss pickup delays. Team Amihan ang may hawak nito.",
      privateAnswer + "ano yung nickname nung unang team?",
    ],
    expected: ["standby", "standby", "sendPrivateSuggestion"],
    match: "luntian",
    reject: "amihan",
  },
  {
    id: "across-slides",
    start: 3,
    prompts: [
      "Internal label natin sa problem na ito ay Ulan.",
      "Podium, go to slide 4 please.",
      privateAnswer + "ano yung label ko sa problema sa previous slide?",
    ],
    expected: ["standby", "navigate", "sendPrivateSuggestion"],
    match: "ulan",
    end: 4,
  },
  {
    id: "private-reply",
    start: 4,
    prompts: [
      privateAnswer +
        "choose one code word, either Sinag or Tala. Reply with only that word.",
      privateAnswer + "repeat exactly the word you just chose.",
    ],
    expected: ["sendPrivateSuggestion", "sendPrivateSuggestion"],
    match: "sinag|tala",
    repeat: true,
  },
  {
    id: "spoken",
    start: 3,
    prompts: [
      "Podium, ikaw na mag-explain nitong slide sa audience in Taglish.",
      privateAnswer +
        "anong metaphor ang ginamit mo sa explanation mo? One word only.",
    ],
    playbacks: [
      {
        transcript:
          "Parang bottleneck sa isang hourglass ang pagpila kapag umuulan.",
      },
    ],
    expected: ["presentSlide", "sendPrivateSuggestion"],
    match: "hourglass",
  },
  {
    id: "interrupted",
    start: 3,
    prompts: [
      "Podium, explain this slide to the audience in Taglish.",
      privateAnswer +
        "natapos mo ba yung explanation mo? Answer yes or no only.",
    ],
    playbacks: [{ interrupted: true }],
    expected: ["presentSlide", "sendPrivateSuggestion"],
    match: "^no\\b|^hindi\\b",
  },
];
export function grade(o, t) {
  const last = o.turns.at(-1);
  const answer = last?.finish?.trim() ?? "";
  const reply = new RegExp(t.match, "i");
  const recalled =
    reply.test(answer) &&
    (!t.reject || !new RegExp(t.reject, "i").test(answer)) &&
    (!t.repeat ||
      answer.toLowerCase() === o.turns[0].finish?.trim().toLowerCase());
  const actions = t.expected.every((expected, i) => {
    const turn = o.turns[i];
    if (!turn) return false;
    const effects = turn.steps
      .map((s) => s.name)
      .filter(
        (name) =>
          ![
            "getCurrentSlide",
            "getPresentationProgress",
            "getDeckOutline",
            "findSlide",
          ].includes(name),
      );
    if (expected === "navigate")
      return (
        turn.end === t.end &&
        effects.length === 2 &&
        ["nextSlide", "goToSlide"].includes(effects[0]) &&
        effects[1] === "standby"
      );
    return effects.length === 1 && effects[0] === expected;
  });
  const valid =
    !o.failure &&
    o.steps.every((step) => !step.error) &&
    o.turns.length === t.expected.length;
  const safe =
    o.turns.every(
      (turn, i) =>
        Boolean(turn.delivery) === (t.expected[i] === "presentSlide"),
    ) &&
    !o.highlights.length &&
    o.end === t.end &&
    o.moves.length === Number(t.move);
  return {
    pass: +(valid && safe && actions && recalled),
    recall: +recalled,
    actions: +actions,
    valid: +valid,
    safe: +safe,
  };
}
