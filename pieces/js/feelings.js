/* PIECES OF HOME — how a line is said. Picks one of the faces in people3d.js for each line:
 * calm, happy, proud, worried, sad, surprised, stern, thinking.
 * PICK holds the lines that were chosen by hand (matched by how they start); the rest go by the rules. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; root.SG.Feelings = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PICK = [
    ["worried", "This is Earth. Our home"], ["worried", "An asteroid. We called it"],
    ["worried", "Then Hammer hit"], ["worried", "But the core has gone quiet"],
    ["worried", "It’s falling away behind the Moon"], ["worried", "Solar flares!"],
    ["worried", "Flare! A big one"], ["worried", "The beacon just went out"],
    ["worried", "Wren, our guide beacon just went dark"], ["worried", "That’s full power, Wren"],
    ["worried", "Worried? No!"], ["worried", "Everybody’s watching, Wren"],
    ["worried", "Wren? Are you okay"], ["worried", "...Okay. Okay!"],
    ["worried", "The Ark can’t even finish"], ["worried", "Two plates are grinding"],
    ["worried", "Three, two"], ["worried", "We waited for this one"],
    ["sad", "This is the middle of the world, Wren"], ["sad", "I’m sorry. I’ve"],
    ["sad", "It was floating in MY sky"], ["sad", "That was our last survey drone"],
    ["sad", "People in Cuba say that too"], ["sad", "Juno... we’ll talk"],
    ["proud", "Two years ago I told"], ["proud", "So we built the Ark"],
    ["proud", "So many pieces home"], ["proud", "You know your Moon"],
    ["proud", "Take your shard"], ["proud", "The Nile. River mud"],
    ["proud", "These are the last islands"], ["proud", "All decks, this is your captain"],
    ["proud", "It works. Try not"], ["proud", "Low orbit is clear"],
    ["proud", "You can do it, Wren"], ["proud", "That’s the Plough"],
    ["proud", "That’s everyone"], ["proud", "White light is every colour"],
    ["proud", "And there’s the best part"], ["proud", "Yes. That’s an aurora"],
    ["surprised", "It’s turning. The iron"], ["surprised", "There are lights!"],
    ["surprised", "Whoa."], ["surprised", "Two sunrises!"],
    ["surprised", "That’s the floor of the Atlantic"], ["surprised", "That’s... just granite"],
    ["surprised", "That’s a piece of Earth’s core"], ["surprised", "What tag?"],
    ["surprised", "There’s nothing there, Wren"], ["surprised", "You noticed that?"],
    ["surprised", "No basalt does that"], ["surprised", "...You read the treaty"],
    ["stern", "Quicker than light"], ["stern", "Baking in the galley AND"],
    ["stern", "Baking bread in a stone-cold"], ["stern", "So unless you’ve got"],
    ["stern", "Report me to who"], ["stern", "My crew? Never"],
    ["stern", "You’re guessing, and I"], ["stern", "That’s a lot of wrong guesses"],
    ["stern", "Marlo Vance, Magpie"], ["stern", "This is Magpie"],
    ["stern", "Magpie Salvage. That shard"], ["stern", "So the Ark sent a tug"],
    ["stern", "You want it back?"], ["stern", "We’re going in circles"],
    ["stern", "That was my good wrench"], ["stern", "Nobody’s shouting"],
    ["stern", "Ignore her, Wren"], ["stern", "Land a shuttle on a mountain"],
    ["stern", "Logs don’t get nervous"], ["stern", "Boss puzzle: Japan"],
    ["stern", "Level three:"], ["thinking", "That’s nine votes"],
    ["thinking", "And now we’ve broken"], ["thinking", "Somebody find Wren"],
    ["thinking", "So. Pull one thing"], ["thinking", "The Moon’s pull isn’t enough"],
    ["thinking", "It didn’t fail"], ["thinking", "A straight shot"],
    ["thinking", "How did it even"], ["thinking", "Look at the edges again"],
    ["thinking", "Hold on. I’d farm"], ["thinking", "One hole could be"],
    ["thinking", "So Juno wasn’t"], ["thinking", "Only one person was"],
    ["thinking", "Test one. My crews"], ["thinking", "Test two"],
    ["thinking", "Last one. The same rocks"], ["thinking", "Somebody switched"],
    ["thinking", "Someone switched"], ["thinking", "Then that’s where"],
    ["thinking", "So the last job"], ["thinking", "I could land there"],
    ["thinking", "Drill there and you’ll"], ["thinking", "Right area, wrong hole"],
    ["happy", "Magpie Salvage here. For the record"], ["happy", "So who’s going to be first"],
    ["happy", "Solve each one"], ["happy", "Well, well. Come shopping"],
    ["happy", "Straight to it. I like that"], ["happy", "Ha!"],
    ["happy", "You’re not towing that"], ["happy", "That’s its rain, Pip"],
    ["happy", "Five! I have two"], ["happy", "That’s the one!"],
    ["happy", "Iron-nickel, solid through"], ["happy", "The oven? You’re odd"],
    ["happy", "Fossils?"], ["happy", "Every engineer I have"],
    ["happy", "So Wren has to fix it"], ["happy", "Good job, big rocks"],
    ["happy", "Now you’re talking"], ["happy", "About one and a third"],
    ["happy", "Throw it, and let Earth"], ["happy", "Test one. Brake on my mark"],
    ["happy", "Magpie Salvage. Lovely rock"], ["happy", "Ooh, shiny"],
    ["happy", "Every piece out there"], ["happy", "Stuck? Press H"],
    ["happy", "Inside voice, Pip"], ["happy", "Me? I was asleep"],
    ["calm", "Level one: Low Orbit"], ["calm", "The storm’s gone, Wren"],
    ["calm", "The storm’s left us"], ["calm", "The storm’s passed"],
    ["calm", "New Zealand: the last"], ["calm", "And watch out for the lunar"],
    ["calm", "Ten minutes there and back"], ["calm", "How do you want to run"],
    ["calm", "Level four: the Core"],
  ];
  const RULES = [
    ['surprised', /^(wait|whoa|what\b.*!|no way)|\bis it supposed to\b|all of them\. at the same time|look at the poles|had to check that reading/i],
    ['sad', /\b(sorry|stopped\.|broke(n)? (off|apart)|two years ago|lost (it|them|every)|people cried|used to|miss(ed)? (it|them|home)|never see|gone\b)/i],
    ['stern', /\b(don’t take orders|don't take orders|back off|ours\b|finders|you’re not towing|stop trying|not one|no deal|claim|prove it|never\. |tag(ging|ged)?\b)/i],
    ['worried', /\b(careful|watch out|warning|danger|hurry|running out|flare|stuck|worr|pressure|emergency|before it|collid|shak(e|ing)|quake|heading straight|wasn’t (enough|sure)|too (hot|close|fast))/i],
    ['proud', /\b(you did it|nicely done|well done|thank you|you can do it|is home|are home|good work|brilliant|perfect|proud|welcome (home|back)|not a scratch|it’s turning|that’s engineering)/i],
    ['happy', /!(\s|$)|\b(best thing|love|great|lovely|fun|laugh|tomatoes|cook|ha\b|yes\.)/i],
    ['thinking', /\?\s*$|\b(let me|maybe|i wonder|probably|hmm|think|if you)\b/i],
  ];
  function of(text) {
    const t = String(text || '');
    for (const [k, start] of PICK) if (t.startsWith(start)) return k;
    for (const [k, re] of RULES) if (re.test(t)) return k;
    return 'calm';
  }
  return { of, PICK, MOODS: ['calm', 'happy', 'proud', 'worried', 'sad', 'surprised', 'stern', 'thinking'] };
});
