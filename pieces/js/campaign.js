/* PIECES OF HOME — the campaign: the Ark's crew, its ship, and the choices that set the
 * order you bring Earth home in. Pure data and logic (no DOM), so tools/verify.js can test it.
 *
 * Everything lives in save.camp:
 *   choices  { c1: 'iceland' | 'srilanka' }   made on the Ark, saved the moment you commit
 *   trust    { eng, agri, nav }  0..3         how much each department trusts you
 *   ship     { power, greenhouse, tracking }  0..3, drawn on the Ark status display
 *   caps     capabilities the crew lend you (e.g. the Plough's brace)
 *   deferred regions waiting for their route to reopen
 *   events   { id: true }  every effect is applied once, keyed by an event id, so replaying a
 *            puzzle, the tutorial, or reloading never applies anything twice
 *   log      [{ e, text }]  what happened, newest last (shown on the Ark)
 *
 * A choice is committed once and never rewritten: replays, undo, reset and restart only touch
 * the puzzle. New Game starts a fresh camp. Old saves are migrated from what they had done. */
(function (root, factory) {
  const K = factory();
  if (typeof module === 'object' && module.exports) module.exports = K;
  else { root.SG = root.SG || {}; root.SG.Campaign = K; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const K = {};

  K.depts = {
    eng: { name: 'Engineering', lead: 'kessa', color: '#ffb35e' },
    agri: { name: 'Agriculture', lead: 'tomas', color: '#c8e36b' },
    nav: { name: 'Navigation', lead: 'sol', color: '#9fd3ff' },
  };
  K.crew = ['kessa', 'tomas', 'sol'];
  K.deptOf = { kessa: 'eng', tomas: 'agri', sol: 'nav' };

  /* ---------- the choices ---------- */
  K.choices = {
    c1: {
      level: 1, shared: 'madagascar',
      title: 'Which island first?',
      who: 'oduya',
      text: 'A storm is closing in, so you can only reach one island right now. The other one opens once the storm is dealt with. Who gets help first?',
      options: {
        iceland: {
          label: 'Iceland first', region: 'Iceland', dept: 'eng',
          gain: 'Steady power for the Ark',
          tool: 'A brake for your tug: stop after one square.',
          toolShort: 'Brake',
          pitch: 'The lights keep failing. What I need to fix them is on Iceland.',
        },
        srilanka: {
          label: 'Sri Lanka first', region: 'Sri Lanka', dept: 'agri',
          gain: 'Seeds for the Ark’s greenhouse',
          tool: 'A helper tug that holds one piece still.',
          toolShort: 'Brace',
          pitch: 'Everyone is eating paste. The seeds for real food are on Sri Lanka.',
        },
      },
    },
  };
  K.choiceIds = Object.keys(K.choices);
  const optOf = (cid, oid) => K.choices[cid] && K.choices[cid].options[oid];
  const otherOf = (cid, oid) => Object.keys(K.choices[cid].options).find(k => k !== oid);

  /* ---------- state ---------- */
  K.fresh = () => ({ v: 1, choices: {}, trust: { eng: 1, agri: 1, nav: 1 }, ship: { power: 1, greenhouse: 0, tracking: 1 }, caps: {}, deferred: [], events: {}, log: [], legacy: false });
  const cap3 = x => Math.max(0, Math.min(3, x));
  function event(camp, id, text, fx) {
    if (camp.events[id]) return false;
    camp.events[id] = true;
    if (fx) fx(camp);
    if (text) { camp.log.push({ e: id, text }); if (camp.log.length > 30) camp.log.shift(); }
    return true;
  }

  /* Commit a choice. Refused (returns false) if it is already made: a choice is never rewritten. */
  K.commit = function (save, cid, oid) {
    const camp = K.ensure(save), ch = K.choices[cid], o = optOf(cid, oid);
    if (!ch || !o || camp.choices[cid]) return false;
    camp.choices[cid] = oid;
    const other = otherOf(cid, oid);
    event(camp, 'commit:' + cid, `${o.label}: ${K.depts[o.dept].name} gets its region first. ${optOf(cid, other).region} waits for the storm to pass.`, c => {
      c.trust[o.dept] = cap3(c.trust[o.dept] + 1);
      if (!save.done || !save.done[other]) c.deferred.push(other);
    });
    return true;
  };

  /* A region came home for the first time (call after every solve; it applies once). */
  K.recovered = function (save, id) {
    const camp = K.ensure(save);
    if (id === 'iceland') event(camp, 'recover:iceland', 'Iceland’s calibration archive is aboard. The habitat lights hold steady.', c => { c.ship.power = cap3(c.ship.power + 1); c.caps.calibration = true; });
    if (id === 'srilanka') event(camp, 'recover:srilanka', 'Sri Lanka’s seed stock is in the greenhouse. The first beds go green.', c => { c.ship.greenhouse = cap3(c.ship.greenhouse + 1); c.caps.plough = true; });
    // A deferred region coming home restores its department's trust: nobody is punished for waiting.
    const k = camp.deferred.indexOf(id);
    if (k >= 0) {
      const o = optOf('c1', id);
      event(camp, 'returned:' + id, `${o.region} is home after the storm. ${K.depts[o.dept].name} stands down from improvising.`, c => { c.deferred.splice(c.deferred.indexOf(id), 1); c.trust[o.dept] = cap3(c.trust[o.dept] + 1); });
    }
    if (id === camp.choices.c1) {
      const w = otherOf('c1', camp.choices.c1);
      event(camp, 'reopen:' + w, `The storm has passed. The route to ${optOf('c1', w).region} is open.`);
    }
  };

  /* Old saves (before the campaign): infer what they would have chosen from what they did. */
  K.ensure = function (save) {
    if (save.camp && save.camp.v === 1) return save.camp;
    const camp = save.camp = K.fresh(), d = save.done || {};
    const did = id => !!(d[id] && !d[id].skipped);
    if (did('iceland') || did('srilanka') || d.iceland || d.srilanka) {
      camp.legacy = true;
      // The old game played Iceland first.
      const first = (d.iceland || !d.srilanka) ? 'iceland' : 'srilanka';
      camp.choices.c1 = first;
      const o = optOf('c1', first), other = otherOf('c1', first);
      event(camp, 'commit:c1', `Carried over from your earlier log: ${o.region} was recovered first.`, c => { c.trust[o.dept] = cap3(c.trust[o.dept] + 1); if (!d[other]) c.deferred.push(other); });
      if (d[first]) K.recovered(save, first);
      if (d[other]) { if (camp.deferred.indexOf(other) < 0) camp.deferred.push(other); K.recovered(save, other); }
      if (d.madagascar) K.recovered(save, 'madagascar');
    }
    return camp;
  };

  /* ---------- order and gates ---------- */
  /* The level's puzzles in the order this campaign plays them. */
  K.order = function (save, level, base) {
    const camp = K.ensure(save), list = base.slice(), lead = ['gap', 'smash', 'lights'].filter(id => list.includes(id)), storm = ['wind'].filter(id => list.includes(id));
    if (level === 1 && camp.choices.c1) {
      const first = camp.choices.c1, other = otherOf('c1', first), rest = list.filter(id => ![first, other, 'madagascar'].concat(lead, storm).includes(id));
      // The storm (The Long Wind) sits between the two islands; the shared board comes once both ideas are taught.
      return lead.concat(first, storm, other, 'madagascar', rest);
    }
    return list;
  };
  /* A choice that has to be made on the Ark before this level can go on (or null). */
  K.pending = function (save, level) {
    const camp = K.ensure(save);
    if (level === 1 && !(save.done && save.done.lights)) return null;   // first the Loom has to wake up
    for (const cid of K.choiceIds) { const ch = K.choices[cid]; if (ch.level === level && !camp.choices[cid]) return cid; }
    return null;
  };
  /* Why a puzzle is locked by the campaign (or null). */
  K.lockedWhy = function (save, id) {
    const camp = K.ensure(save);
    for (const cid of K.choiceIds) {
      const ch = K.choices[cid];
      if (ch.options[id] && !camp.choices[cid] && !(save.done && save.done[id])) return 'Decide on the Ark';
      if (ch.shared === id && !camp.choices[cid]) return 'Decide on the Ark';
    }
    return null;
  };
  K.isDeferred = (save, id) => K.ensure(save).deferred.indexOf(id) >= 0;

  /* What the crew lend you in a mend puzzle. brakes: extra brake burns; brace: letters the
   * crew tug may hold. Every valid state gets at least one of the two in the shared puzzle. */
  K.mendTools = function (save, id, def) {
    const camp = K.ensure(save), out = { brakes: 0, brace: [], braceBy: null };
    if (id === 'madagascar') {
      const c = camp.choices.c1 || 'iceland';
      if (c === 'iceland') out.brakes = 1;
      else { out.brace = (def && def.braceTarget) ? [def.braceTarget] : ['A']; out.braceBy = 'plough'; }
    }
    return out;
  };

  /* ---------- words ---------- */
  /* The puzzle's briefing and hints, rewritten for this campaign. Returns a partial def. */
  K.variant = function (save, id, def) {
    const camp = K.ensure(save), c1 = camp.choices.c1;
    if (id === 'madagascar' && def.byTool) {
      const v = c1 === 'srilanka' ? def.byTool.brace : def.byTool.brake;
      return Object.assign({}, v);
    }
    if ((id === 'iceland' || id === 'srilanka') && c1) {
      const who = K.depts[optOf('c1', id).dept].lead;   // the department head who asked for it briefs you
      return def.introBy && def.introBy[who] ? { intro: [who, (c1 === id ? 'The storm’s left us a gap. ' : 'The storm’s passed. ') + def.introBy[who]] } : null;
    }
    return null;
  };
  /* A crew member's reaction after a region comes home for the first time (or null). */
  const LATER = {
    gap: ['pip', 'You flew INTO the planet. And then OUT of it. Can we do that again? Please?'],
    smash: ['kessa', 'Forty years I’ve been telling people not to do that. Beautiful work.'],
    lights: ['pip', 'I can see my street! Well, I can see the light where my street was. Same thing.'],
    wind: ['sol', 'You just steered a hurricane by poking it. The storm’s moving off. Both islands are clear now.'],
    britain: ['tomas', 'My grandmother was from Leeds. She’d have made you a cup of tea and told you to sit down.'],
    cuba: ['oduya', 'The Gulf Stream has something to push against again. Well done, Wren.'],
    aroundback: ['sol', 'You went round the Moon and came out faster than you went in. I had to check that reading twice.'],
    bendit: ['reyes', 'You bent that path without touching it. I’m putting it in the textbook.'],
    miners: ['bram', 'Fair’s fair. You looked at the evidence. Most people just shout at us.'],
    ocean: ['oduya', 'The ocean floor is home. I can see blue from my window, Wren.'],
    salvage: ['marlo', 'Fine. That one’s yours. Don’t tell anybody I said so.'],
    beacon: ['sol', 'The beacon is lit, and everybody still has a job. Nicely done.'],
    flare: ['kessa', 'Not a scratch on that hull. I’m almost disappointed.'],
    shell: ['reyes', 'The shell is closed. Listen. You can almost hear how quiet it is in there.'],
    hawaii: ['tomas', 'Volcanic soil. You have no idea what I can grow in volcanic soil.'],
    newzealand: ['oduya', 'That was the last island. The whole map has its edges back.'],
    coreshard: ['kessa', 'You threw a mountain of iron round a planet. On purpose. Tell me when you want a job.'],
    dynamo: ['reyes', 'Every compass on the Ark just swung round. All of them. At the same time.'],
  };
  K.reaction = function (save, id) {
    const camp = K.ensure(save), c1 = camp.choices.c1; if (LATER[id]) return LATER[id]; if (!c1) return null;
    const lines = {
      iceland: c1 === 'iceland' ? ['kessa', 'The archive’s intact. I’m building a brake for your tug. It’ll be ready for Madagascar. But there’s still a storm between you and Tomas’s seeds.'] : ['kessa', 'Calibration tables, at last. Lights to full. You kept your word, and my crew noticed.'],
      srilanka: c1 === 'srilanka' ? ['tomas', 'Seed stock’s in the beds already. The Plough will fly with you to Madagascar. But there’s still a storm between you and Kessa’s archive.'] : ['tomas', 'You came back for us. The children are planting the first tray right now.'],
      madagascar: c1 === 'iceland' ? ['kessa', 'One brake burn, right where it counted. Told you it would work.'] : ['tomas', 'The Plough held that piece like a fence post. Her crew won’t stop talking about it.'],
    };
    return lines[id] || null;
  };

  /* What each crew member says on the Ark, by where the campaign stands. Lines use the
   * dialogue format in content.js. */
  const LATER_TALK = {   // Level 2, Level 3, Level 4, and once the core is running
    kessa: [['The Moon. Everything out there costs you momentum, so stop trying to buy it with fuel.', 'Swing round something heavy and let it do the work. That’s not cheating. That’s engineering.'],
      ['The belt’s full of rock, and the rock doesn’t look where it’s going.', 'I’ve added plating where I could. The rest is you paying attention.'],
      ['I’ve kept reactors running my whole life. I’ve never started one the size of a planet.', 'It works from the inside out, though. They all do. Remember that when you get there.'],
      ['Hear that? No, you don’t. I turned the emergency generators off. We don’t need them any more.', 'Go on. Get out of my engine room. Go and look at it.']],
    tomas: [['The first tomatoes are in. Small, and a bit sour. People cried.', 'The ice miners on the Moon are a proud lot. Listen to them before you argue.'],
      ['We’ve got more seedlings than beds now. A good problem.', 'Those salvagers have a cook aboard, I hear. Nobody with a kitchen is all bad.'],
      ['I’ve been sorting seeds into two boxes. One for the Ark. One for home.', 'I’d put them off for so long, the ones for home. Bring me somewhere to plant them, Wren.'],
      ['The home box is packed. It’s by the airlock. I keep checking on it.', 'Green lights in the sky, over green fields. I never thought I’d get to see both.']],
    sol: [['I’ve plotted the Moon run. Gravity does the steering, if you let it.', 'When the line on your screen turns gold, trust it.'],
      ['It’s a long way out to the belt. Your voice will reach us a few minutes late.', 'So if we don’t laugh at your jokes, wait a bit.'],
      ['I’ve had to throw out half my charts. Earth’s pulling properly again.', 'You can swing a shard right round it now. I worked out three paths. Finding them is your job.'],
      ['My compass works. It just points. I’d forgotten they did that.', 'I’ve plotted the last course. It’s a very short one. Down.']],
  };
  K.talk = function (save, who) {
    const camp = K.ensure(save), c1 = camp.choices.c1, d = save.done || {};
    const L = (text, w) => ({ who: w || who, text });
    const now = d.dynamo ? 5 : save.level;   // later levels: what they think of where you are now
    if (now >= 2 && LATER_TALK[who]) return LATER_TALK[who][Math.min(now, 5) - 2].map(t => L(t));
    if (who === 'kessa') {
      if (!c1) return [L('Kessa Ilunga, Chief Engineer. Short version: the reactor is fine, the instruments that tell me it’s fine are not.'), L('Iceland’s survey station holds the calibration archive. With it I can keep the lights on, and give your tug a brake that stops you after exactly one square.'), L('Tomas will tell you people are hungry. He’s right. I’m telling you that if the lights fail, the greenhouse fails too.')];
      if (c1 === 'iceland' && !d.iceland) return [L('You picked us. Then don’t waste the window: the archive is in the middle of Iceland.'), L('And Wren? Tomas took it well. Better than I would have.')];
      if (c1 === 'srilanka' && !d.iceland) return [L('Half lights. My crew is retuning the reactor by hand every shift.'), L('I’d have chosen the same, probably. Seeds don’t wait. Just come for Iceland next.')];
      if (c1 === 'iceland') return [L('Steady power, all decks. First time since the impact.'), L(d.srilanka ? 'And Tomas got his seeds. Nobody had to lose for anybody else to win. Remember that out there.' : 'Now go get Tomas his seeds. I mean it.')];
      return [L('You came back for the archive. Lights are at full.'), L('My crew talked about you all shift. Good things, mostly.')];
    }
    if (who === 'tomas') {
      if (!c1) return [L('Elder Tomas, farm co-op. Four hundred people, and the greenhouse beds are bare.'), L('Sri Lanka’s hill terraces kept a seed vault. Bring it home and we plant this week.'), L('Our tug, the Plough, would fly with you. She can’t knock pieces, but she can hold one so still that whatever you knock into it stops dead.')];
      if (c1 === 'srilanka' && !d.srilanka) return [L('Thank you. The Plough is fuelled and her crew is ready.'), L('Kessa won’t say it, but half lights are hard on everyone. Don’t keep Iceland waiting long.')];
      if (c1 === 'iceland' && !d.srilanka) return [L('We wait, then. My crew is keeping the seedlings alive under emergency lamps.'), L('I understand the choice. Power keeps us all alive. Just come back for us.')];
      if (c1 === 'srilanka') return [L('First green shoots in the beds. The children named one after you.'), L(d.iceland ? 'And Kessa has her lights. That is how a ship should work.' : 'Now Kessa’s turn. Go get her archive.')];
      return [L('You came back, like you said. The Plough’s crew is planting with everyone else.'), L('Waiting was hard. But it wasn’t for nothing: the lights you brought keep the beds warm.')];
    }
    if (who === 'sol') {
      if (!c1) return [L('Sol Amari, navigation. I don’t take sides; I take readings.'), L('The storm front crosses low orbit in one window. Either island is flyable inside it. The other one has to wait for the storm.'), L('Then it’s on to Madagascar, with whatever tool your first pick earns you. Whatever you choose, it’s a delay, not a loss.')];
      if (!d.madagascar) return [L('Window’s holding. Two islands first, then Madagascar.'), L(c1 === 'iceland' ? 'Kessa’s brake burn will matter there: open space, no walls to stop you where you need to be.' : 'The Plough’s brace will matter there: the cape is loose, and loose pieces fly off when you knock them.')];
      return [L('Storm’s gone. Every route is clear now.'), L('I’ve started logging every recovery. Later, the Moon run will need beacons, and beacons need someone the Navigation crew trusts.', 'sol')];
    }
    return [L('…')];
  };

  /* One line on each crew member's card: where they stand right now. */
  const LATER_MOOD = {
    kessa: ['Tuning your tug for the Moon run', 'Bolting on plating for the belt', 'Thinking about how you start a planet', 'Has switched the emergency power off'],
    tomas: ['Picking the first tomatoes', 'Running out of room for seedlings', 'Packing a box of seeds for home', 'Waiting by the airlock with the seeds'],
    sol: ['Plotting slingshots', 'Tracking you, a few minutes late', 'Redrawing every chart', 'Watching a compass that works'],
  };
  K.mood = function (save, who) {
    const camp = K.ensure(save), c1 = camp.choices.c1, d = save.done || {}, now = d.dynamo ? 5 : save.level;
    if (now >= 2 && LATER_MOOD[who]) return LATER_MOOD[who][Math.min(now, 5) - 2];
    if (who === 'kessa') return !c1 ? 'Wants Iceland: the calibration archive' : !d.iceland ? (c1 === 'iceland' ? 'Counting on you: the archive is on Iceland' : 'Improvising: tuning the reactor by hand') : 'Steady power on every deck';
    if (who === 'tomas') return !c1 ? 'Wants Sri Lanka: seed stock for the beds' : !d.srilanka ? (c1 === 'srilanka' ? 'The Plough is fuelled and flying with you' : 'Improvising: seedlings on emergency light') : 'Planting the first beds';
    if (who === 'sol') return !c1 ? 'Neutral: one safe window, either island' : !d.madagascar ? 'Tracking the storm front' : 'All routes clear';
    return '';
  };
  /* Ark status, for the display. */
  K.status = function (save) {
    const camp = K.ensure(save), s = camp.ship;
    return {
      power: s.power, greenhouse: s.greenhouse, tracking: s.tracking,
      powerText: ['Blackout', 'Dim: reactor on guesswork', 'Steady', 'Full'][s.power],
      greenText: ['Bare beds', 'Seedlings', 'Growing', 'Harvest'][s.greenhouse],
      trackText: ['Blind', 'One beacon', 'Two beacons', 'Full net'][s.tracking],
      improvising: camp.deferred.map(id => ({ id, dept: optOf('c1', id).dept, region: optOf('c1', id).region })),
    };
  };
  return K;
});
