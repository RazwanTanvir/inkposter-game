import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { get, ref, serverTimestamp, set, update } from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-inkposter-rules-test';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const rules = readFileSync(resolve(process.cwd(), 'database.rules.json'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    database: {
      host: '127.0.0.1',
      port: 9000,
      rules,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearDatabase();
});

afterAll(async () => {
  await testEnv.cleanup();
});

async function seedDrawingRoom() {
  const now = Date.now();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, 'rooms/X7K9'), {
      meta: {
        roomCode: 'X7K9',
        hostUid: 'alex',
        createdAt: now,
        locked: false,
      },
      settings: {
        mode: 'CLASSIC',
        rounds: 2,
        turnDurationMs: 12000,
        imposterCount: 1,
        categoryFilter: 'ALL',
        tieRule: 'IMPOSTER_WINS',
      },
      public: {
        phase: 'DRAWING',
        roundId: 1,
        dealerUid: 'alex',
        category: 'Animals',
        wordCommitment: 'hash123',
        turnOrder: ['alex', 'maya', 'sam'],
        totalTurns: 6,
        activeTurnIndex: 1,
        activeDrawerUid: 'maya',
        handoffMs: 1500,
        turnStartedAt: now - 3000,
        takenColors: {
          crimson: 'alex',
          cobalt: 'maya',
          teal: 'sam',
        },
      },
      players: {
        alex: {
          name: 'Alex',
          colorId: 'crimson',
          colorHex: '#D62828',
          joinedAt: now - 5000,
          roleType: 'PLAYER',
          score: 0,
        },
        maya: {
          name: 'Maya',
          colorId: 'cobalt',
          colorHex: '#1D4ED8',
          joinedAt: now - 4000,
          roleType: 'PLAYER',
          score: 0,
        },
        sam: {
          name: 'Sam',
          colorId: 'teal',
          colorHex: '#0F766E',
          joinedAt: now - 3000,
          roleType: 'PLAYER',
          score: 0,
        },
      },
      presence: {
        alex: { online: true, lastSeen: now },
        maya: { online: true, lastSeen: now },
        sam: { online: true, lastSeen: now },
      },
      rounds: {
        '1': {
          private: {
            alex: { role: 'ARTIST', word: 'Giraffe', salt: 's1', aliases: [] },
            maya: { role: 'ARTIST', word: 'Giraffe', salt: 's1', aliases: [] },
            sam: { role: 'IMPOSTER' },
          },
          dealerVault: {
            word: 'Giraffe',
            salt: 's1',
            aliases: [],
            imposterUids: { sam: true },
          },
          strokes: {
            '0': {
              playerUid: 'alex',
              colorHex: '#D62828',
              done: true,
              chunks: {
                '0': '1000,1000;2000,2000',
              },
            },
          },
        },
      },
    });
  });
}

describe('RTDB Anti-Cheat Security Rules', () => {
  it('blocks reading room root, other player secrets, and dealerVault', async () => {
    await seedDrawingRoom();
    const samDb = testEnv.authenticatedContext('sam').database();
    const anonDb = testEnv.unauthenticatedContext().database();

    // Unauthenticated users cannot read anything
    await assertFails(get(ref(anonDb, 'rooms/X7K9/public')));
    // Authenticated imposter cannot read room root
    await assertFails(get(ref(samDb, 'rooms/X7K9')));
    // Imposter cannot read another player's private role or dealerVault
    await assertFails(get(ref(samDb, 'rooms/X7K9/rounds/1/private/alex')));
    await assertFails(get(ref(samDb, 'rooms/X7K9/rounds/1/dealerVault')));
    // Imposter CAN read their own private node
    await assertSucceeds(get(ref(samDb, 'rooms/X7K9/rounds/1/private/sam')));
  });

  it('enforces single-stroke, active-turn-only, append-only, bounded stroke chunks', async () => {
    await seedDrawingRoom();
    const samDb = testEnv.authenticatedContext('sam').database();
    const mayaDb = testEnv.authenticatedContext('maya').database();

    // Sam (not active drawer) cannot draw on Maya's turn
    await assertFails(
      set(ref(samDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/0'), '1000,1000;1500,1500'),
    );

    // Maya cannot erase or overwrite Alex's previous stroke
    await assertFails(set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/0/chunks/0'), '0,0'));

    // Maya cannot submit out-of-bounds coordinates (> 10000)
    await assertFails(
      set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/0'), '15000,2000'),
    );

    // Maya CAN write valid quantized chunk on her turn
    await assertSucceeds(
      update(ref(mayaDb), {
        'rooms/X7K9/rounds/1/strokes/1/playerUid': 'maya',
        'rooms/X7K9/rounds/1/strokes/1/colorHex': '#1D4ED8',
        'rooms/X7K9/rounds/1/strokes/1/chunks/0': '2100,4500;2400,4200',
      }),
    );

    // Maya CANNOT overwrite chunk 0 once written
    await assertFails(
      set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/0'), '3000,3000'),
    );

    // Maya locks her stroke; afterwards she CANNOT add chunk 1
    await assertSucceeds(set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/done'), true));
    await assertFails(
      set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/1'), '3000,3000'),
    );
  });

  it('enforces blind voting, no self-votes, and immutable votes', async () => {
    await seedDrawingRoom();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await set(ref(ctx.database(), 'rooms/X7K9/public/phase'), 'VOTING');
    });

    const alexDb = testEnv.authenticatedContext('alex').database();
    const samDb = testEnv.authenticatedContext('sam').database();

    // Self-vote is blocked
    await assertFails(set(ref(samDb, 'rooms/X7K9/rounds/1/votes/sam'), 'sam'));

    // Valid vote succeeds
    await assertSucceeds(
      update(ref(alexDb), {
        'rooms/X7K9/rounds/1/votes/alex': 'sam',
        'rooms/X7K9/rounds/1/voteStatus/alex': true,
      }),
    );

    // Overwriting an existing vote is blocked
    await assertFails(set(ref(alexDb, 'rooms/X7K9/rounds/1/votes/alex'), 'maya'));

    // Sam cannot peek at Alex's vote while VOTING
    await assertFails(get(ref(samDb, 'rooms/X7K9/rounds/1/votes/alex')));
    await assertFails(get(ref(samDb, 'rooms/X7K9/rounds/1/votes')));
    // Public voteStatus IS readable
    await assertSucceeds(get(ref(samDb, 'rooms/X7K9/rounds/1/voteStatus')));
  });

  it('hides secretWord during FINAL_GUESS until imposter submits guess or deadline passes', async () => {
    await seedDrawingRoom();
    const now = Date.now();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.database();
      await update(ref(db), {
        'rooms/X7K9/public/phase': 'FINAL_GUESS',
        'rooms/X7K9/public/guessDeadline': now + 20000,
        'rooms/X7K9/rounds/1/tally': {
          accusedUid: 'sam',
          isTie: false,
          imposterCaught: true,
          imposterUids: { sam: true },
          counts: { sam: 2, maya: 1 },
        },
      });
    });

    const alexDb = testEnv.authenticatedContext('alex').database();
    const samDb = testEnv.authenticatedContext('sam').database();

    // Neither reveal nor premature reveal write is allowed before guess/deadline
    await assertFails(get(ref(samDb, 'rooms/X7K9/rounds/1/reveal')));
    await assertFails(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/reveal'), {
        word: 'Giraffe',
        salt: 's1',
        outcome: 'ARTISTS_WIN',
      }),
    );

    // Non-imposter cannot submit finalGuess
    await assertFails(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/finalGuess'), {
        text: 'Elephant',
        submittedAt: serverTimestamp(),
        submittedByUid: 'alex',
      }),
    );

    // Caught imposter CAN submit finalGuess
    await assertSucceeds(
      set(ref(samDb, 'rooms/X7K9/rounds/1/finalGuess'), {
        text: 'Giraffe',
        submittedAt: serverTimestamp(),
        submittedByUid: 'sam',
      }),
    );

    // Now dealer/artist can write reveal & transition to RESULTS
    await assertSucceeds(
      update(ref(alexDb), {
        'rooms/X7K9/rounds/1/reveal': {
          word: 'Giraffe',
          salt: 's1',
          outcome: 'IMPOSTER_STOLE_WIN',
        },
        'rooms/X7K9/public/phase': 'RESULTS',
      }),
    );

    await assertSucceeds(get(ref(samDb, 'rooms/X7K9/rounds/1/reveal')));
  });

  it('rejects | pen-lift chunks and chunk >= 60 in classic 1-stroke mode', async () => {
    await seedDrawingRoom();
    const mayaDb = testEnv.authenticatedContext('maya').database();

    await assertFails(
      set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/0'), '|2100,4500;2400,4200'),
    );
    await assertFails(
      set(ref(mayaDb, 'rooms/X7K9/rounds/1/strokes/1/chunks/60'), '2100,4500'),
    );
  });

  it('supports unlimited time (0) and unlimited strokes (| segments & chunk 75)', async () => {
    await seedDrawingRoom();
    const now = Date.now();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await update(ref(ctx.database()), {
        'rooms/X7K9/settings/turnDurationMs': 0,
        'rooms/X7K9/settings/unlimitedStrokes': true,
        'rooms/X7K9/public/turnStartedAt': now - 60000,
      });
    });

    const alexDb = testEnv.authenticatedContext('alex').database(); // host
    const mayaDb = testEnv.authenticatedContext('maya').database(); // active drawer
    const samDb = testEnv.authenticatedContext('sam').database();   // non-host

    // Maya can keep drawing even 60s into her turn, with | segment markers and chunk index 75
    await assertSucceeds(
      update(ref(mayaDb), {
        'rooms/X7K9/rounds/1/strokes/1/playerUid': 'maya',
        'rooms/X7K9/rounds/1/strokes/1/colorHex': '#1D4ED8',
        'rooms/X7K9/rounds/1/strokes/1/chunks/0': '1000,1000;2000,2000',
        'rooms/X7K9/rounds/1/strokes/1/chunks/75': '|5000,5000;6000,6000',
      }),
    );

    // Non-host (Sam) cannot skip online drawer Maya when timer is unlimited
    await assertFails(set(ref(samDb, 'rooms/X7K9/rounds/1/strokes/1/done'), true));

    // Host (Alex) CAN skip an AFK drawer when timer is unlimited
    await assertSucceeds(set(ref(alexDb, 'rooms/X7K9/rounds/1/strokes/1/done'), true));
  });

  it('allows imposter finalGuess with server-set guessStartedAt and with unlimited guessDurationMs: 0', async () => {
    await seedDrawingRoom();
    const now = Date.now();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await update(ref(ctx.database()), {
        'rooms/X7K9/public/phase': 'FINAL_GUESS',
        'rooms/X7K9/public/guessStartedAt': now - 5000,
        'rooms/X7K9/public/guessDurationMs': 30000,
        'rooms/X7K9/public/guessDeadline': null,
        'rooms/X7K9/rounds/1/tally': {
          accusedUid: 'sam',
          isTie: false,
          imposterCaught: true,
          imposterUids: { sam: true },
          counts: { sam: 2, maya: 1 },
        },
      });
    });

    const samDb = testEnv.authenticatedContext('sam').database();
    await assertSucceeds(
      set(ref(samDb, 'rooms/X7K9/rounds/1/finalGuess'), {
        text: 'Giraffe',
        submittedAt: serverTimestamp(),
        submittedByUid: 'sam',
      }),
    );

    // Unlimited guess time case (guessDurationMs: 0)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await update(ref(ctx.database()), {
        'rooms/X7K9/public/guessDurationMs': 0,
        'rooms/X7K9/public/guessStartedAt': now - 120000,
        'rooms/X7K9/rounds/1/finalGuess': null,
      });
    });

    await assertSucceeds(
      set(ref(samDb, 'rooms/X7K9/rounds/1/finalGuess'), {
        text: 'Giraffe',
        submittedAt: serverTimestamp(),
        submittedByUid: 'sam',
      }),
    );
  });

  it('allows host to close room and return players (including spectators) to lobby mid-round', async () => {
    await seedDrawingRoom();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await set(ref(ctx.database(), 'rooms/X7K9/players/maya/roleType'), 'SPECTATOR');
    });

    const alexDb = testEnv.authenticatedContext('alex').database();
    const samDb = testEnv.authenticatedContext('sam').database();

    // Non-host cannot close room
    await assertFails(update(ref(samDb, 'rooms/X7K9/meta'), { closed: true, locked: true }));

    // Host can return everyone to lobby mid-round and promote spectator to PLAYER
    await assertSucceeds(
      update(ref(alexDb), {
        'rooms/X7K9/public/phase': 'LOBBY',
        'rooms/X7K9/public/dealerUid': 'maya',
        'rooms/X7K9/public/category': null,
        'rooms/X7K9/public/wordCommitment': null,
        'rooms/X7K9/public/activeDrawerUid': null,
        'rooms/X7K9/public/turnStartedAt': null,
        'rooms/X7K9/public/guessStartedAt': null,
        'rooms/X7K9/public/guessDurationMs': null,
        'rooms/X7K9/public/guessDeadline': null,
        'rooms/X7K9/players/maya/roleType': 'PLAYER',
      }),
    );

    // Host can close the room
    await assertSucceeds(update(ref(alexDb, 'rooms/X7K9/meta'), { closed: true, locked: true }));
  });

  it('enforces safe host transfer to existing players only', async () => {
    await seedDrawingRoom();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await set(ref(ctx.database(), 'rooms/X7K9/public/phase'), 'LOBBY');
    });

    const alexDb = testEnv.authenticatedContext('alex').database();
    const samDb = testEnv.authenticatedContext('sam').database();

    // Non-host cannot transfer host
    await assertFails(set(ref(samDb, 'rooms/X7K9/meta/hostUid'), 'sam'));

    // Host cannot transfer host to a non-existent UID
    await assertFails(set(ref(alexDb, 'rooms/X7K9/meta/hostUid'), 'ghost_uid'));

    // Host CAN transfer host (and dealerUid in LOBBY) to existing player Maya
    await assertSucceeds(
      update(ref(alexDb), {
        'rooms/X7K9/meta/hostUid': 'maya',
        'rooms/X7K9/public/dealerUid': 'maya',
      }),
    );
  });

  it('forbids leaking word description to IMPOSTER private node', async () => {
    await seedDrawingRoom();
    const alexDb = testEnv.authenticatedContext('alex').database();

    // Imposter cannot receive description
    await assertFails(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/private/ghost_imp'), {
        role: 'IMPOSTER',
        description: 'Crispy hollow street-food balls',
      }),
    );

    // Artist CAN receive description
    await assertSucceeds(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/private/ghost_art'), {
        role: 'ARTIST',
        word: 'Fuchka',
        description: 'Crispy hollow street-food balls',
        salt: 's2',
      }),
    );
  });

  it('allows rate-limited valid spectator reactions during DRAWING and rejects spam/invalid kinds', async () => {
    await seedDrawingRoom();
    const samDb = testEnv.authenticatedContext('sam').database();

    // Invalid kind rejected
    await assertFails(
      set(ref(samDb, 'rooms/X7K9/rounds/1/reactions/sam'), {
        kind: 'BAD_KIND',
        at: serverTimestamp(),
        name: 'Sam',
        colorHex: '#0F766E',
      }),
    );

    // Valid reaction succeeds
    await assertSucceeds(
      set(ref(samDb, 'rooms/X7K9/rounds/1/reactions/sam'), {
        kind: 'SUS',
        at: serverTimestamp(),
        name: 'Sam',
        colorHex: '#0F766E',
      }),
    );

    // Immediate spam (< 1500ms) is rejected
    await assertFails(
      set(ref(samDb, 'rooms/X7K9/rounds/1/reactions/sam'), {
        kind: 'LMAO',
        at: serverTimestamp(),
        name: 'Sam',
        colorHex: '#0F766E',
      }),
    );

    // Valid NINJA ("Ninposter") reaction from another player succeeds and enforces rate limit
    const alexDb = testEnv.authenticatedContext('alex').database();
    await assertSucceeds(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/reactions/alex'), {
        kind: 'NINJA',
        at: serverTimestamp(),
        name: 'Alex',
        colorHex: '#D62828',
      }),
    );
    await assertFails(
      set(ref(alexDb, 'rooms/X7K9/rounds/1/reactions/alex'), {
        kind: 'SUS',
        at: serverTimestamp(),
        name: 'Alex',
        colorHex: '#D62828',
      }),
    );
  });
});
