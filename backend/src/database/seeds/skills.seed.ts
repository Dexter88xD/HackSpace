import type { EntityManager } from 'typeorm';
import { Skill } from '../../domains/skills/entities/skill.entity';
import { cleanSkillName } from '../../domains/skills/dto/skill-validation.dto';

const SKILLS = [
  'JavaScript',
  'TypeScript',
  'Python',
  'C',
  'C++',
  'SQL',
  'React',
  'NestJS',
  'PostgreSQL',
  'Docker',
  'Linux',
  'Git',
  'Cybersecurity',
  'Data Engineering',
  'Machine Learning',
];

export async function seedSkills(manager: EntityManager): Promise<void> {
  for (const value of SKILLS) {
    const name = cleanSkillName(value);
    const normalizedName = name.toLowerCase();

    const exists = await manager.existsBy(Skill, {
      normalizedName,
    });

    if (!exists) {
      await manager.save(
        Skill,
        manager.create(Skill, {
          name,
          normalizedName,
        }),
      );
    }
  }
}
