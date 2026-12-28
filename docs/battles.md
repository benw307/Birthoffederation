# Battles

How the 1999 game and BotF2 handle battles, and a proposal for iPhone, iPad and computer.
The proposal needs the owner's OK.

## The 1999 game

From search excerpts of the manual, tutorial and fan guides. The pages themselves were blocked, so check details before relying on them.

- Before a battle, the player picks manual or automatic. Automatic shows only the result.
- A battle runs in tactical turns of about 15 seconds. Both sides give orders, then all orders play out at once in 3D.
- Orders go to single ships or to groups of one type.
- It is a draw after 50 turns (from the spec).

| Order | What it does |
|---|---|
| Charge | Close in and fire everything |
| Assault | Fire from a distance. Sources disagree on the range. Not available to fast attack ships |
| Circle / Harry | Circle the enemy at long range |
| Flyby / Strafe | Cross the enemy's side and fire up close |
| Evade | Dodge while firing |
| Ram | Last resort collision |
| Retreat | Try to leave |

Cloaked ships uncloak when given a tactic. Starbases are very strong. Troop transports do not fight, but are needed to invade.

## BotF2 (2018 version, read and run)

- No movement, position or range. Each side gives an order, then ships fire in random order.
- Orders are Engage, Rush, Formation, Target Transports, Hail and Retreat. Computer players give one order to the whole fleet.
- Weapons roll to hit, and crew experience changes accuracy.
- Retreat is a chance, and is harder when outgunned or rushed.
- Invasion is a separate step: attack orbital defenses, bombard, land troops or stand down. Troops fight the population's ground strength.

Test: 120 battles per row, three seeds.

| Side A | Side B | A wins |
|---|---|---|
| 10 cruisers | 10 of the same | 38-52% |
| 12 cruisers | 10 of the same | 100% |
| 5 advanced cruisers | 10 basic cruisers | 5-15% |
| 10 with Formation | 10 with Engage | 40-55% |
| 10 with Rush | 10 with Formation | 10-20% |

A small lead in numbers always wins, and most orders barely matter. **We should follow the 1999 game here, not BotF2.**

## Proposal

**Keep from the 1999 game:** simultaneous turns, its orders, groups by ship type, manual or automatic, retreat, cloaking, starbases, and a draw after 50 turns.

**Change:**

- Three range bands (long, medium, close) replace free 3D movement. Orders move groups between bands.
- Each order beats some orders and loses to others, and the screen shows which.
- Ships beyond the first eight in a fleet fire at half strength, as in the spec.
- The enemy's last order is visible. Its next one is not.

### One battle

1. **Before:** both fleets, win chance, likely losses. Choose Command, Automatic, Hail or Retreat.
2. **Orders:** up to four groups: command, strike, fast attack, support. Each keeps its last order until changed.
3. **Play:** about five seconds of action. Tap to skip.
4. **Repeat,** or press Finish to let the computer play it out.
5. **After:** losses, damage, experience, and invasion choices if the system is open to attack.

Battles that do not involve the player are never shown. Lopsided ones default to Automatic.

### Each device

| | iPhone | iPad | Computer |
|---|---|---|---|
| Battlefield | Top half, portrait. Full width in landscape | Large, beside a fleet panel | Large, fleets on both sides |
| Giving orders | Tap a group card, then an order | Tap a group, then an order or an enemy | Click, or number keys for groups and letters for orders |
| Single ships | Tap a group card to open its ships | Ship list in the panel | All ships listed |
| Main button | Fight, full width at the bottom | Fight, bottom right | Fight, or Space |
| Camera | Follows the action. Pinch to zoom | Pinch and drag | Scroll and drag |

- The same battle rules run everywhere, so a save gives the same result on each device.
- The rules produce a list of events and the screen only replays it. That lets 2D come first and 3D be added later without touching the rules.
- Every order has a name and icon, never color alone. Reduced motion shows a short written result instead of movement.

### Checks (targets, not measurements)

- Equal fleets with equal orders win 45-55%.
- 12 against 10 identical ships wins 65-85%, not 100%.
- Good orders move the win chance by at least 15 points in an even fight.
- 5 ships one technology level ahead are close to even against 8 older ones.
- A typical battle takes 4-8 turns and under two minutes on an iPhone.
- The forecast is within 5 points of the real win rate, as in the spec.

## Questions for the owner

- Is 2D with range bands enough for the first version, or is 3D essential?
- Should large battles be hands-on by default, or automatic unless chosen?
