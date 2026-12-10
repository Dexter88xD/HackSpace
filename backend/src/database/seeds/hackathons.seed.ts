import type { EntityManager } from 'typeorm';
import type { User } from '../../domains/users/entities/user.entity';
import { Hackathon } from '../../domains/hackathons/entities/hackathon.entity';
import { HackathonSettings } from '../../domains/hackathons/entities/hackathon-settings.entity';
import {
  HackathonPhase,
  HackathonPhaseName,
} from '../../domains/hackathons/entities/hackathon-phase.entity';
import {
  HackathonUser,
  HackRoleName,
} from '../../domains/hackathons/entities/hackathon-user.entity';

const DAY = 24 * 60 * 60 * 1000;
const PHASE_DURATION = 7 * DAY;

const PHASE_NAMES = [
  HackathonPhaseName.LAUNCH,
  HackathonPhaseName.REGISTRATION,
  HackathonPhaseName.IN_PROGRESS,
  HackathonPhaseName.EVALUATION,
  HackathonPhaseName.FINISHED,
];

const HACKATHONS = [
  { title: 'Future Innovators', phase: -1 },
  { title: 'Open Source Challenge', phase: 0 },
  { title: 'Smart Cities Hackathon', phase: 1 },
  { title: 'Data Engineering Challenge', phase: 2 },
  { title: 'Cybersecurity Cup', phase: 3 },
  { title: 'Green Technology Challenge', phase: 4 },
  { title: 'Web Development Challenge', phase: 1 },
];

export async function seedHackathons(
  manager: EntityManager,
  organizer: User,
): Promise<void> {
  const now = Date.now();

  for (const event of HACKATHONS) {
    const title = `[DEMO] ${event.title}`;

    const existing = await manager.existsBy(Hackathon, {
      title,
    });

    if (existing) continue;

    const start =
      event.phase === -1
        ? now + 2 * DAY
        : now - event.phase * PHASE_DURATION - DAY;

    const hackathon = await manager.save(
      Hackathon,
      manager.create(Hackathon, {
        title,
        description: `A collaborative challenge focused on ${event.title}.`,
        organizationName: 'HackSpace Community',
        startAt: new Date(start),
        endAt: new Date(start + PHASE_NAMES.length * PHASE_DURATION),
      }),
    );

    await manager.save(
      HackathonSettings,
      manager.create(HackathonSettings, {
        hackathon,
        minTeamMembers: 1,
        maxTeamMembers: 3,
        filesLimit: 3,
        fileMaxSize: 10 * 1024 * 1024,
      }),
    );

    await manager.save(
      HackathonUser,
      manager.create(HackathonUser, {
        hackathon,
        user: organizer,
        hackRoleName: HackRoleName.ORGANIZER,
      }),
    );

    const phases = PHASE_NAMES.map((phaseName, index) =>
      manager.create(HackathonPhase, {
        hackathon,
        phaseName,
        description: `${phaseName.replace(/_/g, ' ')} phase`,
        startAt: new Date(start + index * PHASE_DURATION),
        endAt: new Date(start + (index + 1) * PHASE_DURATION),
      }),
    );

    await manager.save(HackathonPhase, phases);
  }
}
