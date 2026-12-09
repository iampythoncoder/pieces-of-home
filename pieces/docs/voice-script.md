# Voice script

Record each line and save it in `voices/` with the file name shown (for example `voices/pip-1abc2de.m4a`). Then run `node tools/voice-script.js manifest`. Lines you haven't recorded yet still use the computer voice.

If a line's text changes, its file name changes too, so run `node tools/voice-script.js` again for the new name.

## Recording tips

- **One line per file.** A phone voice memo (.m4a) is fine. Rename it to the file name in the table.
- **Quiet room, phone about a hand's width from your mouth.** Recording inside a closet full of clothes, or under a blanket, kills echo.
- **Act it.** Say it like the character, a little bigger than feels natural. Leave half a second of silence at each end.
- **Split the cast.** One person can play two or three characters by changing their voice. Pip is 11, so a younger sibling is perfect.
- **Check it.** Run the game through a local server and open `tools/listen.html` to hear every line in order.
- **Credit yourselves.** List who voiced whom in the game credits and the portfolio.

To make every line with an AI voice instead, run `node tools/make-voices.js` (see the top of that file).

## Captain Oduya (Commander of the Ark)

| File name | Where | Line |
|---|---|---|
| `oduya-1r0c1vx` | Cutscene: intro | This is Earth. Our home. Two years ago, our telescopes spotted something heading straight for it. |
| `oduya-1k0nsbo` | Cutscene: intro | An asteroid. We called it Hammer. We tried to nudge it off course, the way NASA’s DART mission did. It wasn’t enough. |
| `oduya-r9ugbn` | Cutscene: intro | So we built the Ark, a ring of space stations, and we evacuated. Every single person made it up here in time. |
| `oduya-gawvj7` | Cutscene: intro | Every piece out there is stuck in a puzzle. Solve each one and it flies home. Bring our planet back, Wren. |
| `oduya-ew3s53` | Cutscene: l1_start | Level one: Low Orbit. Seven pieces are drifting close to Earth, and one more is hidden. |
| `oduya-1nlo794` | Cutscene: l1_end | Then that’s where you’re going next. |
| `oduya-vwftl` | Cutscene: l2_start | And watch out for the lunar ice miners. They don’t take orders from the Ark. |
| `oduya-2aqbky` | Cutscene: l2_end | And a salvage crew is already out there, tagging them. |
| `oduya-qxix8u` | Cutscene: l3_start | Level three: the asteroid belt. Falling rock, solar flares, and the biggest pieces of all. |
| `oduya-1vnq97z` | Cutscene: l3_end | So the last job is the hardest one. We restart the heart of the world. |
| `oduya-ora8hp` | Puzzle intro: The Council | The council can't agree which region to restore next. Ask each of them what they need, then propose the one region that works for everyone. |
| `oduya-byx11c` | Puzzle intro: Around the Back | A piece is behind the Moon and you've barely any fuel. Dive close, through the glowing band, to charge a slingshot. When it fires, point at the piece. |
| `oduya-1ajsewn` | Puzzle intro: Rock Rhythm | Lanes of tumbling rock lie between you and the piece. Wait in the calm gaps, cross when it's clear, then bring the piece back here. |
| `oduya-zzqjpq` | Puzzle intro: Solar Flare | Solar flares! Clamp the piece and tow it east. When the warning sounds, hide in the dark shadow behind a rock. |
| `oduya-6t0gs2` | Conversation: council | Thanks for coming, Wren. The Loom can take one new region at a time, and this council can’t agree which. |
| `oduya-13nkaug` | Conversation: council | Four candidates: the Nile plate, the Andes plate, the Sahara plate and the Pacific seafloor. What do you want to do? |
| `oduya-jrfz1t` | Conversation: council | Which region do you propose? |
| `oduya-ybuab9` | Conversation: council | Then it’s agreed. Send the drones. |

## Dr Reyes (Geologist)

| File name | Where | Line |
|---|---|---|
| `reyes-1cdda1v` | Cutscene: intro | Then Hammer hit. Earth cracked into twenty-eight giant pieces. |
| `reyes-xcma2w` | Cutscene: intro | But the core is still warm. That glowing net around it is the Loom. Bring a piece close, and the Loom pulls it home, like a jigsaw piece clicking into place. |
| `reyes-1lhtc3b` | Cutscene: l1_start | Each piece is a different kind of puzzle: flying, sliding, a jigsaw, scanning rocks, even a council meeting. I’ll explain each one as you get there. |
| `reyes-6s7bgp` | Cutscene: l1_end | Low orbit is clear. But the impact threw other pieces all the way out to the Moon. |
| `reyes-vmu1ql` | Cutscene: l2_start | Level two: the Moon. Out here, gravity, sunlight and magnets are your tools. |
| `reyes-11jjqdk` | Cutscene: l2_end | The biggest pieces flew farthest: all the way out to the asteroid belt. |
| `reyes-51icp7` | Cutscene: l3_start | Ignore her, Wren. For now. |
| `reyes-16rmxdq` | Cutscene: l3_end | Twenty-four pieces home. Earth’s shell is almost whole. |
| `reyes-147b6pk` | Cutscene: l3_end | But the core has gone quiet. Without it, Earth has no magnetic field, and the Sun will blow the new air away. |
| `reyes-8wper0` | Puzzle intro: Clamp On | First piece! Thrust with W and turn with A and D. There are no brakes in space, so to slow down, turn round and thrust. Get close, press E to clamp on, then stop it inside the glowing catcher. |
| `reyes-bgwtpm` | Puzzle intro: Slide Lock | No friction out here: your tug slides until it hits something, and whatever it hits slides on. Use the arrow keys to knock the chunk into the glowing clamp. |
| `reyes-g9cvtp` | Puzzle intro: Real or Rock? | Only one of these three rocks is really a piece of Earth. Fly up to each one and press E to scan it. Then go back and press E on the right one. |
| `reyes-jper45` | Puzzle intro: Bedrock First | Boss puzzle! Rock goes back the way it was made: the glowing orange mantle piece first, then the crust on top. And watch your fuel. |
| `reyes-xzp7a0` | Puzzle intro: Hidden Shard | Your scanner found a shard nobody else could see. Two chunks, two clamps. Plan your bounces. |
| `reyes-9dz0wi` | Puzzle intro: Bend It | Click the pads to place up to two gravity beacons. They bend the piece's path. When the purple line runs into the catcher, press Launch. |
| `reyes-10p7pfy` | Puzzle intro: Push and Pull | These chunks are full of iron, so your tractor can pull them too. Press E to switch between push and pull. |
| `reyes-1yjjuol` | Puzzle intro: Ocean Floor | Boss puzzle: three plates of Atlantic seafloor. Once a plate locks in, it becomes a wall. So the order matters. |
| `reyes-kihg39` | Puzzle intro: Tractor Test | A tangle only a strong tractor can work. Pull, knock, and lock both chunks. |
| `reyes-x0s7fp` | Puzzle intro: Heavy Lift | This core shard is four times heavier than your tug. You can't tow it, so bump it into the catcher, like billiards. The orange line shows where it's heading. |
| `reyes-9wdz5k` | Puzzle intro: Shell Lock | The last boss of the belt: three plates of Earth's shell. Knock them and pull them into the Loom. |
| `reyes-jidioo` | Puzzle intro: Twin Suns | Two suns, two frozen pieces, one crew window. Each beam needs its own path. |
| `reyes-49e894` | Conversation: council | And I keep telling everyone: physics decides this, not votes. |
| `reyes-1vh7wiv` | Conversation: council | The Loom can only hold a plate that touches pieces already in place. The Andes don’t touch anything we’ve restored, yet. |
| `reyes-1hsiheq` | Conversation: council | The Loom can only hold a plate that touches pieces already in place. The Nile, Sahara and Pacific plates all touch what you’ve restored. The Andes don’t, not yet. |
| `reyes-65ntp8` | Conversation: council | The Andes? The Loom can’t hold it there. It wouldn’t touch anything we’ve restored, and it would drift right off. |
| `reyes-16ip7cj` | Conversation: council | And it touches the pieces we have, so the Loom can hold it. Good thinking, Wren. |

## Pip (Age 11 · evacuee)

| File name | Where | Line |
|---|---|---|
| `pip-1mrvfd7` | Cutscene: intro | And that’s your tug, Wren! No weapons. Just a clamp, a tractor beam and a scanner. |
| `pip-iyhd94` | Cutscene: intro | Wait! Before you go: what did you do before all this? |
| `pip-1y0lvbr` | Cutscene: l1_start | Stuck? Press H for a hint! And three stars means you did it perfectly. |
| `pip-1u2d7ii` | Cutscene: l1_end | Look! You can see Africa again! Well, part of it. |
| `pip-1ujwtl0` | Cutscene: l3_end | You can do it, Wren. I know you can. |
| `pip-gnrbh2` | Puzzle intro: Turn to Fit | It's a jigsaw of Africa! Click a piece, turn it with Q or E, and drop it where the land and the ocean match. |
| `pip-8148px` | Conversation: council | Somewhere with a river! You can’t swim in a field. |
| `pip-ztez2x` | Conversation: council | A river. A real one, with fresh water. |
| `pip-gk4p8a` | Conversation: council | A river! The Nile and the Andes both have big rivers. The Pacific is just salt water, and the Sahara’s all sand. |
| `pip-wsohnd` | Conversation: council | The ocean? You can’t drink salt water. And you can’t farm it, Tomas says. |
| `pip-1b6x4jq` | Conversation: council | A river! YES! |

## Bram (Lunar ice miners)

| File name | Where | Line |
|---|---|---|
| `bram-gh407r` | Cutscene: l2_end | Tug pilot! Your Earth is starting to look like a planet again. |
| `bram-12owh6q` | Puzzle intro: Mirror Melt | That piece is frozen in our ice. Flip the mirrors to aim sunlight at it, and keep it out of my crew's window! |
| `bram-1rzny3q` | Puzzle intro: Moon Miners | So you're the tug pilot. Want that rock back? Convince me. |
| `bram-nwcb9e` | Conversation: miners | So the Ark sent a tug. That rock in my hangar? Hauled it in myself. Fair salvage. |
| `bram-lr0gal` | Conversation: miners | You want it back, you’ll have to give me a reason. |
| `bram-kefl6u` | Conversation: miners | Stolen? It was floating in MY sky. Try again, tug pilot. |
| `bram-mti2tr` | Conversation: miners | ...Clean water first, for my crews. Fine. You’ve got yourself a deal. |
| `bram-cvhwgx` | Conversation: miners | Fossils? Huh. Seashells don’t sell up here. Take it. |
| `bram-qomgd` | Conversation: miners | Ha! All right. Question one. My crews mine water ice. Where on the Moon do we find it? |
| `bram-1fez81g` | Conversation: miners | Wrong. Sunlight would boil it straight off into space. Think colder. |
| `bram-708cja` | Conversation: miners | Right. Question two. I radio my sister on the Ark, back near Earth. How long until she hears me? |
| `bram-1xkmnw2` | Conversation: miners | Nope. Radio is light, and light from the Moon takes a bit over a second to reach Earth. Eight minutes is sunlight. |
| `bram-1h3n0i1` | Conversation: miners | Last one. Why is the Moon covered in craters, but Earth isn’t? |
| `bram-wdtq2g` | Conversation: miners | Ha! Earth gets hit plenty. That’s why we’re all up here, isn’t it? What erases the scars? |
| `bram-un0uwr` | Conversation: miners | Not bad. You know your Moon. |
| `bram-11h8ekq` | Conversation: miners | Take your rock. And tell the Ark we want the first glass of Earth water. |

## Marlo Vance (Captain · Magpie Salvage)

| File name | Where | Line |
|---|---|---|
| `marlo-1naffia` | Cutscene: l3_start | This is Magpie Salvage. Anything with our tag on it is ours, tug pilot. Keep your distance. |
| `marlo-pjwnaj` | Puzzle intro: Salvage Claim | Magpie Salvage. That shard is ours. Give me one good reason to hand it over. |
| `marlo-1ii2hv0` | Conversation: salvage | Marlo Vance, Magpie Salvage. That big shard is ours. We tagged it first. Salvage law. |
| `marlo-2eq716` | Conversation: salvage | It’s worth a fortune in iron. So unless you’ve got something better, push off. |
| `marlo-lz4hjj` | Conversation: salvage | Well? |
| `marlo-vw77dd` | Conversation: salvage | Report me to who? Earth? Ha. Try again. |
| `marlo-1yxxs06` | Conversation: salvage | ...You read the treaty. Fine. I’m a salvager, not a pirate. It’s yours. |
| `marlo-ubh0wp` | Conversation: salvage | You noticed that? We’ve been limping for a week. ...Deal. |
| `marlo-usbv44` | Conversation: salvage | Iron, kid. Iron sells. A shard that big must be packed with it. |
| `marlo-s6bsdt` | Conversation: salvage | ...Then where am I supposed to find iron out here? |
| `marlo-ta63ip` | Conversation: salvage | Scanned it. Rock and ice. You’re wasting my time. |
| `marlo-1yim5do` | Conversation: salvage | Iron-nickel. Solid through. That’s a better haul than your crust any day. |
| `marlo-10k5ly` | Conversation: salvage | Take your shard. And Wren? Keep an eye on your beacons out here. |
| `marlo-ksb2ui` | Conversation: beacon | My crew? Never. ...Fine. Ask them yourself. Rook, Tamsin, Juno: answer the pilot. |
| `marlo-16shlb9` | Conversation: beacon | Who do you want to talk to? |
| `marlo-mfnpf3` | Conversation: beacon | Well? Who switched it off? |
| `marlo-fffway` | Conversation: beacon | Juno? Why Juno? |
| `marlo-bdlntw` | Conversation: beacon | That’s not evidence, that’s a guess. Give me a real reason. |
| `marlo-1k9nqb8` | Conversation: beacon | Juno... we talked about this. Wren: the beacon’s back, and you’ve got my respect. |

## Ark Control (Radio)

| File name | Where | Line |
|---|---|---|
| `ark-sjynjf` | Puzzle intro: Dish Relay | Ark Control here. We lost contact with two Loom dishes. Click the links to turn them until the signal from the Ark reaches both dishes. |
| `ark-grxx7g` | Puzzle intro: Let Go Now | The sling arm is swinging you round. Watch the green line. When it points into the catcher, press E to let go. |
| `ark-e56dly` | Puzzle intro: Who Cut the Beacon? | Someone switched off our guide beacon. Talk to the crew, check the logs, and find out who isn't telling the truth. |
| `ark-1u74wdm` | Puzzle intro: Big Relay | The belt relay is scrambled. Turn the links until all three dishes light up. The dark links are bolted down. |
| `ark-qpiqi1` | Conversation: beacon | Wren, the guide beacon at the belt relay just went dark. Eleven drones are drifting blind. Someone switched it off by hand. |
| `ark-7q9jza` | Conversation: beacon | Beacon log: switched off by hand at 02:40, from the hatch beside the galley. |
| `ark-1ewr0zz` | Conversation: beacon | Engine room log: coolant pump restarted by hand at 02:31, 02:38 and 02:47. The engine room is at the far end of the ship from that hatch. |

## Elder Tomas (Farm co-op)

| File name | Where | Line |
|---|---|---|
| `tomas-55fq3n` | Conversation: council | People are hungry. It has to be farmland. |
| `tomas-tn9ded` | Conversation: council | Food. Somewhere we can grow crops. Not desert, not ocean. |
| `tomas-dhd55t` | Conversation: council | Food, Wren. We can’t farm sand, and we can’t farm salt water. So not the Sahara, and not the Pacific. |
| `tomas-1s3if84` | Conversation: council | The Sahara is beautiful, but nothing grows in it. People need food first. |
| `tomas-1hy2qtv` | Conversation: council | The Nile. Rich soil along the river. Yes. We can farm that. |

## Rook (Magpie pilot)

| File name | Where | Line |
|---|---|---|
| `rook-3oka6j` | Conversation: beacon | Me? I was asleep in my bunk all night. Ask Juno, we share a cabin. |
| `rook-168kkpx` | Conversation: beacon | I was ASLEEP! Even Juno says so. |

## Tamsin (Magpie engineer)

| File name | Where | Line |
|---|---|---|
| `tamsin-1k71zd9` | Conversation: beacon | I was in the engine room all night, fighting that coolant leak. Never left. Check the engine log if you don’t believe me. |
| `tamsin-1bpptxt` | Conversation: beacon | Look at the engine log. I was restarting that pump at 02:38 and 02:47, at the other end of the ship. |

## Juno (Magpie cook)

| File name | Where | Line |
|---|---|---|
| `juno-1mqlxvf` | Conversation: beacon | I was in the galley all night, baking bread for the crew. Didn’t hear a thing. Though Rook was snoring like a drill again, kept me up for hours. |
| `juno-194rd1s` | Conversation: beacon | ...Okay. Okay! It was me. I thought if the drones couldn’t find the shard, Marlo could keep it, and we’d all get paid. |
| `juno-1el1cds` | Conversation: beacon | I’m sorry. I’ll switch it back on right now. |
