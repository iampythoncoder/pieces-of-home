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
      title: 'Debris storm: one recovery window',
      who: 'oduya',
      text: 'A debris storm is crossing low orbit. Sol has found one safe window: time for one recovery before the shared run to Madagascar. The other region’s route reopens once the storm thins around Madagascar. Nobody gets left behind; somebody has to wait.',
      options: {
        iceland: {
          label: 'Iceland first', region: 'Iceland', dept: 'eng',
          cargo: 'Engineering’s calibration archive, on Iceland’s geothermal survey station',
          tool: '+1 BRAKE in Madagascar. Kessa calibrates your thrusters for one exact one-cell stop.',
          toolShort: '+1 brake burn',
          ship: 'Dependable power: the habitat lights hold steady.',
          waits: 'Sri Lanka waits. Tomas’s farm crew keeps the seedlings alive on emergency light.',
          pitch: ['kessa', 'The reactor’s running on guesswork. The archive on Iceland has the calibration tables. Bring it home and I can promise steady lights, and a brake burn that stops you dead after one cell.'],
          cost: ['tomas', 'Then my seed stock waits in a cold vault. We’ll manage. We always do. But don’t forget us out there.'],
        },
        srilanka: {
          label: 'Sri Lanka first', region: 'Sri Lanka', dept: 'agri',
          cargo: 'Agricultural seed and soil stock, from Sri Lanka’s hill terraces',
          tool: 'BRACE in Madagascar. The co-op’s tug, the Plough, holds the north cape still, so anything knocked into it stops dead.',
          toolShort: 'The Plough’s brace',
          ship: 'Greenhouse started: the first beds go green.',
          waits: 'Iceland waits. Kessa’s crew hand-tunes the reactor and the habitat runs at half light.',
          pitch: ['tomas', 'People on this ship are eating paste. Sri Lanka’s seed stock goes straight into the greenhouse. And the Plough flies with you: she can hold a piece steady while you knock the others into it.'],
          cost: ['kessa', 'Then I’m tuning a reactor by ear for another week. Fine. Half lights. Just don’t make it two weeks.'],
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
    if (id === 'madagascar' && camp.choices.c1) {
      const w = otherOf('c1', camp.choices.c1);
      event(camp, 'reopen:' + w, `The storm has thinned around Madagascar. The route to ${optOf('c1', w).region} is open again.`);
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
    const camp = K.ensure(save), list = base.slice();
    if (level === 1 && camp.choices.c1) {
      const first = camp.choices.c1, other = otherOf('c1', first), rest = list.filter(id => id !== first && id !== other && id !== 'madagascar');
      return [first, 'madagascar', other].concat(rest);
    }
    return list;
  };
  /* A choice that has to be made on the Ark before this level can go on (or null). */
  K.pending = function (save, level) {
    const camp = K.ensure(save);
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
      const o = optOf('c1', id), first = c1 === id;
      if (first) return { intro: [K.depts[o.dept].lead, id === 'iceland' ? 'Storm window’s open. The archive is on the survey station in the middle of Iceland. Weld the island and it comes home with it.' : 'Storm window’s open. The seed vault is in the hills of Sri Lanka. Weld it whole and it comes home with the island.'] };
      return { intro: [K.depts[o.dept].lead, id === 'iceland' ? 'The storm’s thinned. My crew has been tuning the reactor by hand for days. Bring Iceland home and we can stop guessing.' : 'The route is open again. My crew kept the seedlings alive on emergency light the whole time. Let’s bring Sri Lanka home.'] };
    }
    return null;
  };
  /* A crew member's reaction after a region comes home for the first time (or null). */
  K.reaction = function (save, id) {
    const camp = K.ensure(save), c1 = camp.choices.c1; if (!c1) return null;
    const lines = {
      iceland: c1 === 'iceland' ? ['kessa', 'The archive’s intact. I’ve already started on your thrusters: one clean brake burn, ready for Madagascar.'] : ['kessa', 'Calibration tables, at last. Lights to full. You kept your word, and my crew noticed.'],
      srilanka: c1 === 'srilanka' ? ['tomas', 'Seed stock’s in the beds already. And the Plough’s fuelled: she flies with you to Madagascar.'] : ['tomas', 'You came back for us. The children are planting the first tray right now.'],
      madagascar: c1 === 'iceland' ? ['kessa', 'One brake burn, right where it counted. Now go get Tomas’s seeds before he starts rationing my coffee.'] : ['tomas', 'The Plough held the cape like a fence post. Now go get Kessa’s archive. She’s been tuning that reactor by ear.'],
    };
    return lines[id] || null;
  };

  /* What each crew member says on the Ark, by where the campaign stands. Lines use the
   * dialogue format in content.js. */
  K.talk = function (save, who) {
    const camp = K.ensure(save), c1 = camp.choices.c1, d = save.done || {};
    const L = (text, w) => ({ who: w || who, text });
    if (who === 'kessa') {
      if (!c1) return [L('Kessa Ilunga, Chief Engineer. Short version: the reactor is fine, the instruments that tell me it’s fine are not.'), L('Iceland’s survey station holds the calibration archive. With it I can give the habitat steady power, and give you a brake burn that stops you after exactly one cell.'), L('Tomas will tell you people are hungry. He’s right. I’m telling you that if the lights fail, the greenhouse fails too.')];
      if (c1 === 'iceland' && !d.iceland) return [L('You picked us. Then don’t waste the window: the archive is in the middle of Iceland.'), L('And Wren? Tomas took it well. Better than I would have.')];
      if (c1 === 'srilanka' && !d.iceland) return [L('Half lights. My crew is retuning the reactor by hand every shift.'), L('I’d have chosen the same, probably. Seeds don’t wait. Just come back for Iceland when the route opens.')];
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
      if (!c1) return [L('Sol Amari, navigation. I don’t take sides; I take readings.'), L('The storm front crosses low orbit in one window. Either island is flyable inside it. Madagascar sits behind the front, so we hit it next either way.'), L('Once the debris thins around Madagascar, the other route reopens. Whatever you choose, it’s a delay, not a loss.')];
      if (!d.madagascar) return [L('Window’s holding. After your first recovery, Madagascar is the next clean approach.'), L(c1 === 'iceland' ? 'Kessa’s brake burn will matter there: open space, no walls to stop you where you need to be.' : 'The Plough’s brace will matter there: the cape is loose, and loose pieces fly off when you knock them.')];
      return [L('Storm’s thinned. Both routes are clear now.'), L('I’ve started logging every recovery. Later, the Moon run will need beacons, and beacons need someone the Navigation crew trusts.', 'sol')];
    }
    return [L('…')];
  };

  /* One line on each crew member's card: where they stand right now. */
  K.mood = function (save, who) {
    const camp = K.ensure(save), c1 = camp.choices.c1, d = save.done || {};
    if (who === 'kessa') return !c1 ? 'Wants Iceland: the calibration archive' : !d.iceland ? (c1 === 'iceland' ? 'Counting on you: the archive is on Iceland' : 'Improvising: tuning the reactor by hand') : 'Steady power on every deck';
    if (who === 'tomas') return !c1 ? 'Wants Sri Lanka: seed stock for the beds' : !d.srilanka ? (c1 === 'srilanka' ? 'The Plough is fuelled and flying with you' : 'Improvising: seedlings on emergency light') : 'Planting the first beds';
    if (who === 'sol') return !c1 ? 'Neutral: one safe window, either island' : !d.madagascar ? 'Tracking the storm front past Madagascar' : 'Both routes clear';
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
