# Game design

Items marked **(built)** exist today. Everything else is a proposal, and its numbers are starting
points for playtesting.

## Pitch

New York is the first map; more cities can follow.

New York, midwinter, power out, bridges sealed. Up to five militias dig in, one per borough. Nobody
knows where the others are. You scout by moving, scavenge buildings for supplies, keep your people
warm, and strike before someone finds your base.

## Match

- 2 to 5 sides: you and 1 to 4 bots **(built)**. The menu shows multiplayer as coming later **(built)**.
- Each side gets a random borough and a random tile in it, at least 10 tiles from other bases **(built)**.
- You win by destroying every other headquarters. After round 40 the side holding the most blocks wins,
  so a match always ends.

## A round

1. **Dawn report:** income, heating bill, spy news.
2. **Orders:** move, search, fight, build and train, in any order.
3. **End round:** bots act, then the next round starts.

## Map and movement

- 40 x 40 tiles. Water splits the boroughs and five bridges join them **(built)**. Bridges are the natural
  choke points.
- A squad has 4 movement points. Streets and bridges cost 1, towers and parks 2 **(built)**. This keeps
  turns short-ranged while the 3D soldiers walk along real streets **(built)**.
- Tiles are a movement rule, not a look. The city is one connected place: each borough has its own street
  grid, blocks and shores ignore tile edges, and tiles appear only as the outline of where a squad can go
  **(built)**.
- Unseen city is a faint outline. Explored city stays dim. Only tiles near your squads and base are
  live, and only there do you see enemies **(built)**.
- **Footprints:** squads leave tracks in the snow for 2 rounds. Tracks show direction, not strength.

## Money and supplies

| Resource | Comes from | Pays for |
|---|---|---|
| Dollars | Blocks you hold, selling finds | Buildings, squads |
| Fuel | Gas stations, searched buildings | Heating squads every round, vehicles |
| Scrap | Searched buildings, wrecks | Weapons, walls, vehicles |
| Food | Shops | Healing, training |
| Intel | Discovery, victories, spies | Unlocks |

## Why nobody can build an endless army

Two limits work together:

- **Beds:** a base houses 3 squads. Each barracks adds 2, up to 9.
- **Heat:** every squad burns 1 fuel a round, and each squad past the fifth burns 2. A cold squad loses
  half its movement, and after two cold rounds it loses soldiers.

A big army is possible, but only while it keeps winning fuel. That pushes players out of their bases.

## Base

The headquarters has a few building slots, and upgrades add more.

| Building | Effect |
|---|---|
| Barracks | +2 beds |
| Generator | Heats 2 squads in the base for free |
| Floodlight | Lights a wide cone. Enemies can see the light from outside it |
| Wall | Blocks a base edge until broken |
| Workshop | Turns scrap into weapons and vehicles |
| Radio room | Allows one spy |

Floodlights are a real choice: safety now, or staying hidden.

## Searching buildings

A squad next to a shop, gas station, pharmacy or office can enter it. The camera cuts to a cutaway of the
inside. Each container takes 3 to 5 seconds to search, then shows what it holds, and you take or leave
each item because a squad carries only 6. Three rules keep this fair in a turn-based game:

- The simulation decides the contents when the search starts. The seconds are only presentation.
- Each container costs 1 movement point, so searching competes with moving.
- Searching makes noise. Each container adds a chance that something is waiting: a trap, looters or an
  enemy squad.

## Combat

Attack an adjacent tile. The game shows the expected result before you commit. Cover decides most fights:
towers and walls protect well, bridges not at all. Attacking from tiles the enemy cannot see adds an ambush
bonus, so scouting is also how you win fights.

## Intel and unlocks

Intel comes from first sight of a landmark, holding a new borough, winning fights and spy reports.

| Tier | Unlocks |
|---|---|
| 1 | Riflemen, scouts |
| 2 | Engineers, medics, floodlights |
| 3 | Radio room, mortars |
| 4 | Armoured trucks, snowploughs that clear a path |
| 5 | Tanks, one helicopter strike a match |

Tanks are strong on open streets, burn 3 fuel a round and cannot enter towers.

## The spy

You hire a spy, choose a borough and lose control of them. They travel on their own. If they find enemies
they put on the enemy's colours, stay 2 to 3 rounds, then walk home. Only when they arrive do you get the
report: the base location is revealed on your map, with squad count and positions **as they were on that
day**, dated so you know how old it is.

The victim can notice, if they pay attention:

- One more soldier stands in the base than the roster lists.
- Footprints lead into the base from outside.
- The spy never fires in a fight.

Clicking a suspect starts a roll call. Catch the spy and you can remove them, or let them go home with
false numbers. Accuse one of your own and that squad loses its next turn.

## Look

A believable New York: detailed, textured buildings under moonlight and snow, with muted colour and an ordered
dot pattern laid over the picture **(built)**. Red means "act here" or "danger" and nothing else. Interface labels are short `name: value` notes on thin red lines, like a technical drawing.
