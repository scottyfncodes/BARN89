# Barn 89

*Our place. Our people. Our kind of chaos.*

A mobile-first family adventure set on the real Barn 89 homestead on Buffalo Gap Rd. Walk around the property, meet Mom, Dad, Jay, Natalie and Grandpa, throw a ball for the dogs, offer the donkeys a carrot (they may decline), pet the barn cats, and play everyone's games. Stars unlock rewards; ornaments and secrets are hidden around the place.

It's a static web app built for iPhone Safari and the Home Screen. No accounts, no backend and no ads. The only outside request is HaveAnApp Pulse, which counts visits anonymously with no cookies. Progress is saved in the browser on each device. It does not sync between phones.

## What's in it

**The homestead.** One shared map, traced from the aerial photo in [`docs/reference/aerial.jpg`](docs/reference/aerial.jpg) (one aerial pixel = two world units). Every scene uses the same map, so the barn in Kitten Cowgirl is the barn on the map.

- The main house (west of the driveway loop), an L like the aerial: the gabled west wing comes forward past the trampoline, and the long main block runs east to the treehouse. The red-mulch garden and doghouse are out back
- Grandpa's house and fenced yard in the north-east, traced from its rooflines: the main block, two gabled bays stepping out toward the back yard (the doggie door in one, his door in the other), the garage set back between them and the east wing, and his porch Christmas tree
- The big front lawn inside the teardrop driveway loop
- The woodshed and woodpile on the west access road
- The round pen (the donkeys' paddock), the riding arena, the stable
- The Loop: the race circuit, mostly on the paths already there, with its start line and sign by the treehouse
- **Barn 89**, the red barn in the south-east, with the old venue sign by the road, the string lights over the lawn, and a guestbook page tucked behind it
- The chicken run in the clearing south-east of the treehouse, and the red-dirt creek woods to the south-west, with a fishing hole at the end of a worn trail from the creek shed (the hole is the game's own addition; the creek bed in the aerial is dry)
- Grandpa's workshop, the garage under the blue star: this was Apple's workshop, where she and Grandpa fixed up and painted antique furniture for her business, Blue Star. Walk up to it and the game says so; a stray half-painted cabinet sits outside

**Opening it.** The first launch on a device is a wrapped present with a gift tag (to, from, a short note; "Merry Christmas" from December 1 through January 6). *Open it* lifts the lid and asks who is opening it, so the homestead greets that person by name. The tag can be read again from the menu. Its words are in `GIFT` in [`src/content/cast.ts`](src/content/cast.ts).

**Games and activities** (each challenge earns up to three stars; one star opens the next challenge; the intro card says what each star takes, and the results say what the next one needs):

| Activity | With | Challenges | How it plays |
| --- | --- | --- | --- |
| Kitten Cowgirl | Natalie | Ranch Roundup, Every Last Cat | Herd barn cats into the corral. Each cat has a personality (shy, curious, hungry, sleepy, distractible). Whistle and treats help. |
| Yard Boss | Jay | The Front Lawn, The Side Yard, Barn 89 Lawn | Zero-turn riding mower on the real lawns. Mow to the target before the clock runs out; straight passes make stripes. Trees, flower beds, toys and the dogs cost seconds. |
| Woodpile | Dad | Morning Pile, Knotty Oak, Before the Freeze | Two steps, shown on screen as *1 Split* and *2 Stack*. Split: tap when the marker is in the gold (it lights up). Stack: tap when the drop line under the sliding piece turns green over the glowing spot on the rack. Gappy rows wobble and fall; rotten logs go on the burn pile (*Toss rotten*). Stars go by how neat the work is, shown as you go. |
| Mom's Morning Rounds | Mom | Morning Rounds | Six chores around the homestead in any order (eggs before the kitchen), on foot and against the clock. The quickest way round is worth working out. |
| Grandpa's Treasure Hunt | Grandpa | Lost and Found | Follow five clues to his lost things, then crack his lockbox. Hints cost a star. |
| Putt-Putt | Grandpa | Grandpa's Green, Around the Ranch | Mini golf, started from Grandpa's putting green. Pull back anywhere and let go to putt. Three holes a round: walls bounce, hay bales soak up speed, sand and mud slow the ball, and a chihuahua, a donkey and a chicken wander across. Finish under par for three stars. |
| Races on the Loop | Natalie | Scooter Race, Monster Truck Race, Lawn Mower Race, Dirt Bike Race, Golf Cart Race | Two laps of the Loop, one circuit on the paths round the middle of the place: down the footpath past the round pen, along the arena fence to the barns, back up the access road through the trees, and across behind the main house to the line by the treehouse. Each race opens with its ride, and you race the ride's owner (or a stand-in when it's yours). Arrows on the ground and glowing gates show the way; three dirt ramps put you in the air. Win and finish fast for three stars. |
| Barn Puzzles | Dad | Hay Loft, Water Line, Big Hay Day, Dry Spell | Started out by the hay bales east of Barn 89. Three puzzles a round. Hay Loft: drag the bales along their length to clear a way and roll the red wagon out the loft door. Water Line: tap pipes to turn them until the water runs from the pump to every trough. Finish at par (fewest moves) for three stars. |
| Barrel Pattern | Mom | Cloverleaf | Out in the riding arena, on foot. Go all the way round each of the arena's three barrels in order (a ring fills as you circle), then run it home out the west gate. Brushing a barrel costs five seconds. |
| Hide and Seek | Jay | Ready or Not | Three rounds, on foot, starting at the treehouse. Jay hides somewhere on the property (from the north-west paddock to the creek woods, fourteen spots) and only shows up once you're close; the card says warmer or colder. *Ask Axle* points the way for twenty seconds on the clock. When Jay is exploring, Natalie hides. |
| Barn Hoops | Natalie | Around the Barn, Beat the Buzzer | Basketball at the hoop hung inside Barn 89, started at the HOOPS sign by the big door. Side view: pull back and down anywhere and let go to shoot, and the dots show the arc. Around the Barn is two balls from each of five spots (the far two are worth three); Beat the Buzzer is sixty seconds, and every basket moves you back a spot. A swish is worth one more. Natalie rebounds; Jay does when she is the one playing. |
| Go Long | Jay and Dad | Go Long, Two Dogs Deep | Backyard football on the grass east of the string lights. Seen from above: Jay and Dad run the chalked routes (Natalie steps in when one of them is throwing), and you tap where the ball should come down, ahead of the runner. Annie (and Axle in the second round) wander the middle and will take a ball that lands near them. The end zone scores the most. |
| Arena Volleyball | Natalie and Mom | First to Five, First to Seven | One on one over the net in the south-west corner of the riding arena. Drag left and right to get under the ball (a gold mark shows where it is coming down); the bump happens by itself, and where the ball meets you decides whether it goes long or drops short. A chalk cross on their sand shows where the return will land from where you are standing. A ball sent straight back to them they jump for and smash, so the way to win is to put the cross where they are not. Giving away fewer points earns more stars. Natalie plays First to Five and Mom plays First to Seven, each watching the other's game; when one of them is exploring she plays the other. |
| Batting Practice | Dad and Jay | Ten Pitches, Over the Fence | Dad pitches Ten Pitches and Jay pitches Over the Fence, with the other one out in the field, from a bucket of balls at the north-east corner of the arena. Tap to swing as the ball reaches the chalk ring: fastballs, changeups and the odd lob. Timing decides single, double, triple or home run, and Axle fetches what stays in the park. Over the Fence only counts home runs. When one of them is batting, the other pitches. |
| Creek Fishing | Dad | Eight Worms, Keepers Only | Down the trail from the creek shed there is a fishing hole. Seen from the side with the water cut away, so you can watch the fish. Tap the water to drop the worm at that spot and depth; a twitch of the bobber is only a nibble, so tap when it goes under. Then hold to reel and let go when the fish runs, or the line snaps; leave it slack too long and the hook falls out. Bluegill and green sunfish near the top, largemouth bass in the middle (a bobber landing on one sends it off), a channel catfish on the bottom. The little fish keep coming; the big ones are all there are, and one that gets off stays wary. The stringer is weighed when the worms are gone, and Keepers Only counts nothing under a pound. There is a boot down there, a turtle on a log that does not like splashing, and things buried in the bank. Dad comes along with the bait can; Jay does when Dad is the one fishing. |

**Family round.** Putt-Putt for two to five people on one phone, from Grandpa's intro card (*Family round: pass the phone*). Pick who is playing and a course (either three-hole course, or both back to back). Everyone plays each hole in turn: a hand-over card calls the next player up, the best score on a hole tees off first on the next one, and a scorecard comes up after every hole (under par is circled, a hole in one is gold). Outright wins are tallied per person on the device and shown on the activity board. It is free play: it never earns or changes stars, and every course is open whatever has been unlocked.

**Life on the homestead.** People and animals keep busy while you explore:
- Mom scatters feed by the chicken run, and now and then takes Jay's mower for a couple of laps of the north lawn.
- Dad takes practice swings at the woodpile, and now and then takes Natalie out on his motorcycle: down the access road to the barns and back, round the driveway loop, and home. Exploring as Natalie or Dad, walk up to the motorcycle (parked by Dad's truck) and tap *Ride with Dad* / *Ride with Natalie* to go along; *Hop off* any time.
- Dad heads down to the creek with a cane pole now and then, and stands fishing beside the Creek Fishing station.
- Jay and Dad meet in the open north-west corner, where the chicken coop used to be, to practise Jay's sports, taking turns with football, baseball and soccer.
- Grandpa moves between his back porch (waving at the trucks on Buffalo Gap Rd), raking his front yard, watering the flower beds and potted geraniums around his house with his green watering can, and practising his putting on the green in his fenced back yard. He is deathly afraid of snakes: now and then a little garter snake turns up while he's out in the yard, he throws his arms up and hurries back to the porch, and Axle chases it off.
- Sparrows peck about on the lawns and take off when you get close; cottontails bolt for the trees; butterflies loop over the flower beds. Smoke curls up from both chimneys, and the tire swing on the big tree swings when you brush past it.
- Roads and paths are a little quicker to travel than the grass, and the puddles on the access road and the Loop splash when you go through. Signposts at the main junctions point the way to the barns, the arena, the round pen, the corral and Grandpa's.
- Every so often a skunk wanders by. Annie always goes after it, always loses, and smells of it for a while afterwards.
- The barn cats mostly live in and around the treehouse: a couple sleep up on its platform, the rest hang about underneath, and one is often up on the roof of the main house. Now and then a dog takes off after a cat; the cat always makes it up the treehouse, the dog barks at the bottom for a bit, then gives up. The cat stays up there a while before coming down.
- The trampoline by the main house can be jumped on: stand on it to bounce, tap *Jump!* for a big one.
- Grandpa's two little black chihuahuas never leave that back yard. They yap at anyone near the fence and come and go through the doggie door in his back wall.

Everyone stops and turns to you when you walk up, and their prompt goes wherever they are (the map shows where everyone is right now). Barn cats move between their favourite spots, the dogs go off sniffing if you stand still too long, Chewy wanders over when you stop at the pen fence, and the chickens shuffle away from the wire. Family members just off screen get a small portrait marker at the edge (gold if you haven't played their game yet). After a minigame you come back to where you started, and the person whose game it was cheers if you earned a star. The family's routines and outings are in [`src/hub/family.ts`](src/hub/family.ts); the animals are in the `Homestead` class in [`src/hub/homestead.ts`](src/hub/homestead.ts).

**Around the place:** the treehouse at the south-east corner of the main house, the one giant tree in the middle of the north lawn (the Yard Boss front lawn mows around it), Grandpa's putting green, Dad's big white truck and motorcycle beside the main house, and Grandpa's (Jimmy's) dark charcoal truck on his drive by the shop.

**The bluebird.** A little bluebird keeps whoever is exploring company. It is there for Apple. It sits a little way off on a fence post, a treetop or a roof ridge, and when you wander on it turns up again near where you are going; walk right up and it stays where it is. At the workshop it sits on the blue star, and it tends to settle nearer Grandpa when he is about. Nothing in the game mentions it: no prompt, no page in the field guide, nothing to collect. It lives in [`src/hub/bluebird.ts`](src/hub/bluebird.ts).

**Animal names:** the barn cats and Grandpa's chihuahuas can be renamed from the menu (*Animal names*). Names are saved on the device and show up everywhere, Kitten Cowgirl included. Annie, Axle, Yoda and Chewy keep their real names.

**Sunday at the Barn:** an optional breakfast at the long table under Barn 89's string lights. Walk up and tap *Sunday breakfast*: the family gathers, there's a squabble over a cinnamon roll and an open gate (patched up), a short grace, a round of "one good thing from this week," and a decision about what the barn becomes now that the wedding seasons are done. The choice hangs on a board under the old venue sign. It's always available, can be left at any point, and never gives stars or rewards. A few quiet details sit around the homestead too: a Bible on the kitchen counter (seen through the window) and a small one at the head of the long table, Jay's little cross necklace, a help-yourself farm stand of extra eggs and tomatoes out by the drive ("Take what you need, share what you can"), and handshakes at the finish line whoever wins a race.

**Who you explore as:** pick anyone from *Who's exploring?* and the place changes a little. Everyone says hello differently depending on who walks up (Grandpa to Natalie: "There's my cowgirl."), and the hellos that mention the time of day follow the real clock (Mom asks Jay about breakfast in the morning, lunch after noon and supper once the lights are on). Each person has something of their own:
- **Grandpa** is always smiling and always working: besides raking, watering and putting, he touches up the cabinet outside the Blue Star shop and washes his truck on the drive, and every so often he calls out something cheerful ("Beautiful day!", "Living the dream!"). Exploring as him, stand idle a few seconds and he wants a job. He can't sit still: he walks briskly, paces even on the porch, moves on sooner than anyone, and shifts foot to foot when he stops to talk (in his hoodie with the sleeves shoved up, Nike running shorts and sneakers). He hums wherever he goes, a brisk tune with barely a breath between times through. Notes drift up off him and you can hear him when you're close (the background tune steps back a little). Exploring as Grandpa, he hums as you walk, and his chihuahuas wag and dance around his feet instead of yapping.
- **Natalie**: walk past a barn cat and it gets up and falls in line behind her. Three or more and it's a cat parade. Stand still beside one to pet it.
- **Mom** gathers eggs at the chicken run (*Gather eggs*; the hens need a minute between), and Chewy and Yoda never turn down her carrots.
- **Dad** loads Annie and Axle into the back of his truck (*Load up the dogs*), and lets them out again. Wander off far enough and they jump down and come along.
- **Jay** throws a football spiral that goes nearly twice as far as the tennis ball, and does a backflip on the trampoline's big jump.

When rain ends a dry stretch and you're close enough to hear, he says "Thank the Lord. We sure needed that." (the first time in a visit, then every third). Once in a long while he's thankful out loud for a fine day too.

The greetings, perks, Grandpa's cheerful calls and his tune are in [`src/content/explorers.ts`](src/content/explorers.ts). Grandpa's tune is an original, written to sit somewhere between a Sunday worship song and Brooks & Dunn (a swung two-step verse, then a chorus that lifts and holds its long notes); it isn't any real song.

**The Blue Star workshop:** walk up to the half-painted cabinet outside Grandpa's workshop and tap *Paint with Grandpa*. This was Apple's workshop, where she and Grandpa restored antique furniture for her business, Blue Star, and the game remembers her by doing the same work: sand off the old finish (drag over the piece), paint it (tap a can on the shelf, drag to paint, mix colors as you like), then tap where the blue star goes. There's no clock, no score and no way to get it wrong. The cabinet comes first, half done in sky blue just as it has always stood out front; then a nightstand, a ladder-back chair and a hope chest. Each finished piece stands outside the shop for good, in the colors you painted it, with its star where you put it. Once all four are done, any piece can be painted again. Grandpa's lines are in [`src/content/blueStar.ts`](src/content/blueStar.ts), written to be edited: they don't put words in Apple's mouth or make up memories of her.

**The Big Country Field Guide:** sixteen wild animals native to Taylor County, out between Wylie and Abilene, living in the corners of the map nobody else uses. A greater roadrunner sprints up and down the west access road, nine-banded armadillos snuffle in the creek woods (startle one and it jumps straight up), black-tailed jackrabbits sit tight in the north-west paddocks, a Texas horned lizard freezes on the red dirt, a white-tail doe and fawn graze at the edge of the woods south of the corral (and bound off, tails up), a flock of Rio Grande turkeys works the meadow behind the barns (the tom fans and gobbles), scissor-tailed flycatchers sally from fence posts, a mockingbird sings from the farm stand roof (and does a fair barn cat, chihuahua and donkey), turkey vultures circle high over the arena, and monarchs rest on the flowers by the scarecrow on their way to Mexico. Down at the creek a great blue heron fishes the shallows below the hole (it lifts off if you rush it, and the first time it leaves a feather on the bank), and after rain an ornate box turtle comes out by the hidden clearing. Four are harder to find, because they keep their own hours: a barn owl on the round pen fence after dark (it swoops off if you rush it and comes back to the same post), a raccoon washing its supper in the creek pools at night, a bobcat slipping along the edge of the creek woods at golden hour on a dry evening, and a painted bunting hopping in the brush by the creek on sunny spring and summer days. After rain, tracks show up in the mud along the creek (raccoon, deer, turkey, armadillo), and *Look at the tracks* says whose they are. Walk close enough for a good look and each goes in the guide (binoculars in the HUD) with one true fact. Fill it for the field hat.

**A day at Barn 89:** the day goes round on its own, about twenty minutes a turn, and it is mostly daylight: morning 30%, afternoon 45%, golden hour 15% and night 10%. Dawn comes up fast, golden hour is long and warm, and night is a short stretch with the windows lit, fireflies, crickets and the treehouse lantern. Everything is open at any hour. It starts from the real clock (a phone picked up at 10 at night lands in the last bit of night, just before sunrise), and the hellos follow it. The light, the cycle and the weather are in [`src/content/sky.ts`](src/content/sky.ts).

**Weather:** mostly sunny, with now and then a spell of clouds, a light rain or a short thunderstorm (a storm always clears through rain into sun, sometimes with a rainbow). Nothing is ever stopped by it and nothing slips. Rain darkens the light, puddles fill and ring, the dry creek runs for a while, frogs croak in chorus, the hens shelter under the coop eaves, the donkeys huddle under the shed, the chihuahuas go in, and the dogs shake off on you after. Rain also washes a few new things loose along the creek banks. In a storm the hens roost.

**Animal life:** the six chickens (five hens and the rooster) peck, scratch, take dust baths and wander out of the run through its gate into the clearing. The rooster crows when morning comes. Now and then a hen leaves an egg wherever she happens to be (*Pick up egg*). *Scatter feed* brings the whole flock running, and for a bit afterwards they follow whoever threw it; one or two fall in behind Grandpa when he walks by. A dog running through sends them flapping. The dogs get petted (and brushed after a skunk) and run zoomies around Natalie and Jay; the cats nap in their own odd places (Ziggy on the trampoline, Biscuit on the long table, Waffles on the coop roof) and some of them play. The donkeys can be brushed at the fence. Nothing needs looking after, nothing gets hungry, and nothing minds being left alone. When there are two things to do, the big button gets one and a smaller button beside it gets the other.

**Natalie and Jay's adventures:** every so often the kids go off on something they thought of themselves, using the places that are already there: a rock tower by the creek, a fairy house in the woods, a stick fort, pictures drawn in the red dirt, a jar of flowers for Grandpa's porch, a nature hunt, puddle jumping after rain, catching fireflies on a summer night, crayon drawings at the long table, a leaf pile in autumn and a snowman when it snows. Nothing announces it; you come across them in the middle of it, they say hi, they chat between themselves, and if you want you can *Join in*. Whatever they make stays behind for a while: the fort and the fairy house stay, the rock tower gets taller each time, rain washes the dirt drawings away and the snowman lasts as long as the snow. Grandpa sometimes wanders over to see what they're up to. Their finds go on the treehouse nature shelf, their crayon pictures get pinned up there, and once the fairy house is built a tiny door appears on the treehouse baseboard. The adventures and their words are in [`src/content/adventures.ts`](src/content/adventures.ts); the kids' side of it is in [`src/hub/family.ts`](src/hub/family.ts).

**Grandpa's day:** besides his garden, workshop and porch, he scatters feed for the hens, calls the donkeys over to the fence, checks on the pups, and stops by when the kids are building something.

**The seasons:** the real calendar sets the look, and that's all it does. Spring has bluebonnets and paintbrush in the grass and blossom in some trees; summer is green and, on clear afternoons, hot enough that the dogs flop in the shade panting and the hens take more dust baths; autumn turns the trees gold, orange and red and drops leaves on the ground; winter leaves some trees bare, puts frost on early mornings, and now and then brings snow that settles over the ground (in winter, about four in ten of the wet spells come down as snow). Fireflies are a spring and summer thing.

**The treehouse:** climb the ladder of the treehouse by the main house (*Climb up*) and you're in Natalie and Jay's headquarters. Cushions, a beanbag, a foam-ball hoop and a toy crate; the binoculars and window are a lookout over the real homestead, live (drag to look around); the telescope finds the moon by day and the Big Dipper at night. Creek treasures go on the shelf, drawings of the wildlife you've seen get pinned up, the pennants, rug and sign can be changed and stay how you leave them, the lantern switches on and off, and there's a loose floorboard and a knothole. The walkie-talkie calls the other kid up. The sign says no grown-ups; grown-ups can still go up. The room is [`src/app/treehouseScene.ts`](src/app/treehouseScene.ts) and its words are in [`src/content/treehouse.ts`](src/content/treehouse.ts).

**The creek woods:** the dry creek now has a bed you can follow from the north fields, through the fishing hole and away to the south-east. Frogs sit on the banks and plop in when you come close, tadpoles dart in the shallow pools, and rocks along the bed can be turned over (crawdads, roly-polies, a skink, and one day a fossil). Stepping stones cross to a trail into the woods and a hollow oak, another trail runs down past the hole to a hidden clearing ringed with trees, and a few things are buried along the banks (*Dig here*). There's no list to tick off. Creek Fishing is just where it was and plays the same. The creek's life is in [`src/hub/creek.ts`](src/hub/creek.ts) and the treasures in [`src/content/treasures.ts`](src/content/treasures.ts).

To see a particular time or weather, add `?time=dawn`, `morning`, `noon`, `afternoon`, `golden`, `sunset` or `night`, and `?weather=sunny`, `cloudy`, `rain`, `storm` or `snow`, and `?date=2026-10-20T10:00` for a season, to the address.

**More Easter eggs:** a fire ant mound by the footpath (stand on it and find out), tumbleweeds that bowl across on the west wind, coyotes howling past the creek on golden evenings, prickly pear on the red dirt, and new places to discover in the paddocks, the meadow and the dry creek.

**Hat Day:** beat each family member at their own game (every challenge with at least one star: Kitten Cowgirl for Natalie, Yard Boss for Jay, Woodpile for Dad, Morning Rounds for Mom, the Treasure Hunt for Grandpa) and the whole family gathers under the big tree on the front lawn. Grandpa opens a box of silly hats: a barn cat for Natalie, a traffic cone for Jay, a plush chicken for Mom, moose antlers for Dad, a propeller beanie for Grandpa, a party hat for Annie and a tiny top hat for Axle. Then a family photo: the flash goes off, confetti comes down, and a print of the picture develops over the lawn (it goes in the scrapbook as its own page). Everyone wears their hat around the homestead afterwards (switch it off in Rewards), and the big tree is there for another photo any time. Progress shows on the Activity Board. The scene is in [`src/content/hatday.ts`](src/content/hatday.ts).

**Rewards:** straw hat, Santa hat and barn cat beanie for the explorer, green and golden mower paint, Deputy the tiger (Natalie rides him in Kitten Cowgirl), Evening at Barn 89 (the string lights come on), Christmas lights with snow, fixed string-light bulbs from Grandpa's hunt, and five rides. Four are unlocked in their owner's own game: Natalie's e-scooter (three stars in Kitten Cowgirl), Jay's mini monster truck (three stars in Yard Boss), Mom's riding mower (two stars in Mom's Morning Rounds) and Dad's dirt bike (three stars in Woodpile). Grandpa's golf cart is his from the start, and so is the Golf Cart Race. A ride switches on when it unlocks: its owner rides it around the homestead whenever they're the one exploring, and its race opens on the Loop. Natalie and Jay each have a bicycle from the start as well (hers teal with a basket, his blue), and their legs pedal it.

**The ride button:** whoever has something to ride gets a round button under the menu, top right, with a picture of it. Tap to hop on, tap again for the next thing they own, and again to walk; it turns gold while they are riding. One thing at a time, and the same switches are in Rewards. Eight Christmas ornaments are hidden around the homestead and get hung on Grandpa's porch tree as you find them.

**Christmas morning:** from December 25 through January 6 there are five presents under Grandpa's porch tree, one for each of them, each in its own wrapping paper. A marker at the edge of the screen points the way. Whoever is exploring opens their own (*Open your present*): the tag has their name on it, the lid comes off, and inside is a bandana in their color that they wear from then on (switch the bandanas off in Rewards). The others stay wrapped until their owner picks up the phone. The names on the tags, the colors and what each tag says are in `PRESENTS` in [`src/content/cast.ts`](src/content/cast.ts). To see it before the day, add `?date=2026-12-25T09:00` to the address.

**Sound and Music:** two switches, on the title screen, the pause screen and the menu. Music turns off just the background tune; Sound turns off everything.

## Customizing the family

Everything family-specific lives in [`src/content/cast.ts`](src/content/cast.ts): names (Mom and Dad go by Mom and Dad in the game; their ids are still `megan` and `jason`), roles, hair, clothes and hats for the five family members, and the names and coats of the two dogs and two donkeys. The barn cats are in [`src/games/kitten/levels.ts`](src/games/kitten/levels.ts). What each person says when you walk up is in [`src/content/activities.ts`](src/content/activities.ts). The Blue Star workshop's pieces, paints and Grandpa's lines are in [`src/content/blueStar.ts`](src/content/blueStar.ts). The Sunday at the Barn script is in [`src/content/sunday.ts`](src/content/sunday.ts); it's written fiction meant to be edited to fit the family (set `INCLUDE_GRACE` to `false` to leave the blessing out). These are fictionalized game roles drawn from family reference photos. Annie (the ninety-pound Labradoodle and Rottweiler mix) and Axle (the twenty-five-pound Mini Schnauzer and French Bulldog mix) are the real dogs; Chewy and Yoda are the real donkeys. Grandpa's chihuahuas (also in `cast.ts`) are Piper (red collar) and Bandit (blue collar). Either can be renamed in the game, or the defaults changed there.

## Getting started

Requires Node 20+ (developed on Node 22) and npm.

```bash
npm install
npm run dev          # http://localhost:5173 (also on your LAN for phone testing)
```

To try it on a phone during development, open the network URL Vite prints from a device on the same Wi-Fi.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check, then build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Vitest unit and simulation tests |
| `npm run test:e2e` | Browser checks against the built app (run `npm run build` first) |
| `npm run check` | lint + typecheck + tests + build |
| `npm run perf` | Frame timing on the iPhone 13 profile with the CPU throttled 4x (run `npm run build` first) |

`npm test` also covers the family round's turn order and scorecard and the map labels. It includes bots that play the games: a careful and a sloppy Woodpile player (to check the star curve), a lawn-mowing bot that must finish every lawn in time, a cat-herding autopilot, and homestead checks that every station, chore, ornament and hunt item is reachable on foot. `tests/difficulty.test.ts` plays every Hat Day game the way people do (late taps, a wobbly line on the lawn, pauses between orders) and holds the star thresholds to two promises: a casual player gets one star in a few tries, and a decent kid can get two; three has to be there for someone with the timing (or the route) down. `tests/goals.test.ts` keeps the star goals on the cards in step with the scoring.

`test:e2e` uses Playwright's Chromium with iPhone 13 portrait and landscape profiles (touch enabled). It answers the Pulse request locally, so a test run is never counted as a visit; set `PW_CHROMIUM` to use a Chromium you already have. It walks through the gift tag and first-launch picker, a full two-player family round of Putt-Putt, the title, explorer picker, homestead, board, map travel, the station prompt and intro card, Yard Boss (driving, pause, restart, quit), Kitten Cowgirl, finishing a Woodpile round, results, the four barn and arena games (a shot, a rally step, a swing and a throw), Morning Rounds, the treasure hunt, persistence across a reload, the Home Screen card, backing up and restoring progress, Christmas morning (all five presents opened) and January 10 (presents gone, bandanas kept), reloading with the network off, the `?fps` overlay, page scrolling, the phone held sideways (every game runs, no message covers a counter or button, the whole map fits), console errors and network requests (nothing outside the app except Pulse). Screenshots go to `test-results/`. If Playwright's browser isn't installed, run `npx playwright install chromium` first.

Debug views: `?overview` shows the whole map on one screen. `?fps` adds a small readout at the bottom of the screen: frames per second, Barn 89's own work per frame, the slowest recent frame, and canvas draw calls. `?date=2026-12-25T09:00` pretends it is that moment, for checking the seasons and Christmas.

## Keeping it: offline play and saved progress

- **Offline.** Production builds register a hand-written service worker ([`src/sw.js`](src/sw.js)). The build ([`scripts/sw-plugin.mjs`](scripts/sw-plugin.mjs)) fills in the files to keep: the page, the hashed JS and CSS, and everything in `public/`. After the first visit the game opens with no signal. The page and icons are served from the phone and refreshed in the background; a new version is downloaded quietly and applied at the next launch, or right away from the **New version ready** button on the title screen, never in the middle of a game. The Pulse script and its requests are never cached or answered by the worker. `vite dev` never registers it.
- **Saves.** Progress lives in `localStorage` on the phone. On the first launch Barn 89 asks the browser to keep it (`navigator.storage.persist()`). In an iPhone Safari tab, a one-time card after the gift tag shows how to add Barn 89 to the Home Screen (Safari can clear a site's data after a while without visits; a Home Screen app is kept). The card can be opened again from the menu.
- **Backup codes.** Menu > Back up progress copies a code like `B89.1.eyJh….3f2a91c0`: a version, the save as base64url JSON (only what differs from a new game), and a CRC-32 checksum. Restore progress takes a pasted code, checks it, shows the stars, ornaments, field guide and furniture it holds next to what's on the phone, and asks before replacing anything. Codes from older versions of the save still restore. See [`src/core/backup.ts`](src/core/backup.ts).

## Continuous integration

[`.github/workflows/check.yml`](.github/workflows/check.yml) runs on every pull request and every push to `main`: `npm ci`, `npm run check`, then Playwright's Chromium and `npm run test:e2e`. If anything fails, the screenshots in `test-results/` are uploaded with the run.

## Deploying

The output is a static site in `dist/` with relative asset paths, so any static host works.

**Vercel:** the repository is connected; merging to `main` deploys production. The framework preset is Vite (build `npm run build`, output `dist`). No environment variables are needed.

To add it to an iPhone Home Screen: open the link in Safari, then Share > Add to Home Screen (on newer iPhones, Share is in the ••• menu by the address bar). It launches full-screen with the barn icon and keeps its progress like an app. A Home Screen copy keeps its own progress, separate from the Safari tab: back up in one and restore in the other to carry it over.

## Project layout

```
src/
  main.ts               app shell: title, homestead, menus, results, the main loop
  app/                  scene adapters (kittenScene, mowerScene, woodScene), HUD, hero art, map screen; edgeTint.ts matches the phone's status bar strip to the scene
  content/              cast.ts (the family, animals and gift tag), activities.ts (games, challenges, rewards), rides.ts (the five rides), sky.ts (the day and the weather), seasons.ts, adventures.ts (the kids' adventures)
  core/                 math, save.ts (local persistence), backup.ts (backup codes), device.ts (Safari tab check), toastSpot.ts (where messages go so they cover nothing), hitStop.ts (the beat of stillness on a great hit)
  hub/                  homestead.ts (explore sim: NPCs, dogs, donkeys, cats, missions), hubView.ts, missions.ts, chickens.ts (the flock), creek.ts (frogs, rocks, digs)
  games/kitten/         Kitten Cowgirl simulation, cat AI, renderer
  games/mower/          Yard Boss simulation, levels, renderer
  games/woodpile/       Woodpile simulation and side-view renderer
  games/putt/           Putt-Putt simulation and renderer; party.ts is the pass-the-phone family round
  games/puzzle/         Barn Puzzles: Hay Loft and Water Line boards, solver, renderer
  games/workshop/       Blue Star workshop: sanding and painting grid, renderer
  games/sports/         Barn Hoops, Go Long, Arena Volleyball, Batting Practice: rules and renderers; draw.ts is their shared stage and balls
  games/fishing/        Creek Fishing: rules (fishing.ts), the fish and tackle (fishArt.ts), side-view renderer
  render/               worldView.ts (shared map renderer), terrain, sprites, people, animals, vehicles;
                        paint.ts (brushwork), foliage, buildings, sunlight.ts (cast shadows, lamp light),
                        scenery.ts (skies, hills and backdrops for the title and the side-on games)
  world/                the map (ranch.ts), collision, navigation grid, shared world
  ui/input.ts           touch joystick, buttons, tap mode
  ui/fpsMeter.ts        the ?fps overlay
  sw.js                 the service worker (offline play)
  audio/sfx.ts          synthesised sounds and music
tests/                  Vitest suites and game-playing bots
scripts/e2e.mjs         Playwright browser checks
scripts/perf.mjs        frame timing under a 4x CPU throttle
scripts/sw-plugin.mjs   builds dist/sw.js with the list of files to keep
scripts/make-icons.mjs  regenerates PNG icons from public/icon.svg
```

### Architecture notes

- **One world, many scenes.** `sharedWorld()` builds the map, collision and nav grid once. The homestead, Kitten Cowgirl and Yard Boss all draw through `WorldView`, which owns the camera, baked terrain tiles, y-sorted buildings/trees/props, ambient animals, decorations and particles; each scene adds its own characters.
- **Simulation, input, rendering and persistence are separate.** Games step at a fixed 60 Hz with no DOM access; renderers interpolate; `Controls` turns touches into a joystick, button presses or taps; `SaveStore` is the only thing that touches `localStorage` and degrades to memory when storage is blocked.
- **Art is code.** Characters, animals, buildings and props are hand-drawn with Canvas 2D in a single storybook style; there are no image assets apart from the app icon.
- **Wildlife** lives in `hub/wildlife.ts` (homes and behaviour), `render/wildlife.ts` (drawings) and `content/wildlife.ts` (the field guide text). Hide-and-seek spots and the barrel pattern are data in `hub/missions.ts`.
- **Adding content:** a new challenge is an entry in `content/activities.ts` plus a level in the game's levels file. New rewards go in `REWARDS`. Map features are plain data in `world/ranch.ts`, and collision is derived from them.

## Artwork

Everything you see is drawn in code for this project (`src/render/`), and the app icon in `public/` (`icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) was made for it too. None of it comes from a third-party asset pack. The one outside piece is the lettering: Rokkitt, by the Rokkitt Project Authors, under the SIL Open Font License (`src/assets/fonts/`). All rights reserved by the family.
