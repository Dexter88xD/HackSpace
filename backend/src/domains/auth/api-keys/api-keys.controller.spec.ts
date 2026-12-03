import { ForbiddenException, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import cookieParser from 'cookie-parser';
import { createHash, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { QueryFailedError } from 'typeorm';
import { PublicHackathonsController } from '../../hackathons/hackathons.controller';
import { HackathonsService } from '../../hackathons/hackathons.service';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { ACTIVE_API_KEY_INDEX, ApiKey } from './api-key.entity';
import { ApiKeysController } from './api-keys.controller';
import { ApiKeysService } from './api-keys.service';

describe('API key HTTP endpoints', () => {
  const jwtSecret = 'test-only-signing-secret';
  const jwt = new JwtService({ secret: jwtSecret });
  const session = (userId: number) =>
    `accessToken=${jwt.sign({ sub: userId })}`;
  const keys = {
    find: jest.fn(),
    findOne: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    existsBy: jest.fn(),
  };
  const hackathons = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    replace: jest.fn(),
  };
  let app: INestApplication<Server>;
  const api = () => request(app.getHttpServer());
  const keyPath = '/api/users/me/api-keys';
  const publicPath = '/api/public/v1/hackathons';

  beforeAll(async () => {
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = jwtSecret;
    try {
      const module = await Test.createTestingModule({
        controllers: [ApiKeysController, PublicHackathonsController],
        providers: [
          ApiKeysService,
          JwtStrategy,
          { provide: getRepositoryToken(ApiKey), useValue: keys },
          { provide: HackathonsService, useValue: hackathons },
        ],
      }).compile();
      app = module.createNestApplication<INestApplication<Server>>();
    } finally {
      if (original === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = original;
    }
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => jest.resetAllMocks());
  afterAll(async () => app?.close());

  it('issues a credential once and only lists metadata for the session owner', async () => {
    const response = await api()
      .post(keyPath)
      .set('Cookie', session(7))
      .send({ userId: 42 })
      .expect(201)
      .expect('Cache-Control', 'private, no-store');
    const issued = response.body as {
      id: string;
      createdAt: string;
      apiKey: string;
    };
    const [id, secret] = issued.apiKey.split('.');
    const secretDigest = createHash('sha256').update(secret).digest();
    expect(id).toBe(issued.id);
    expect(secret).toMatch(/^[a-f0-9]{64}$/);
    expect(keys.insert).toHaveBeenCalledWith({
      id,
      userId: 7,
      createdAt: new Date(issued.createdAt),
      secretDigest,
    });

    keys.find.mockResolvedValue([{ ...issued, secretDigest }]);
    await api()
      .get(keyPath)
      .set('Cookie', session(7))
      .expect(200, [{ id, createdAt: issued.createdAt }]);
    expect(keys.find).toHaveBeenCalledWith({
      where: { userId: 7, revokedAt: expect.any(Object) as unknown },
      select: { id: true, createdAt: true },
    });
  });

  it('requires a session to manage keys and maps the active-key constraint to 409', async () => {
    await api()
      .post(keyPath)
      .set('X-API-Key', `${randomUUID()}.${'a'.repeat(64)}`)
      .expect(401);
    expect(keys.insert).not.toHaveBeenCalled();

    keys.insert.mockRejectedValueOnce(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), {
          code: '23505',
          constraint: ACTIVE_API_KEY_INDEX,
        }),
      ),
    );
    await api().post(keyPath).set('Cookie', session(7)).expect(409);
  });

  it('restricts revocation to the owner and allows retries', async () => {
    const id = randomUUID();
    keys.update.mockResolvedValueOnce({ affected: 0 });
    keys.existsBy.mockResolvedValueOnce(false);
    await api()
      .delete(`${keyPath}/${id}`)
      .set('Cookie', session(9))
      .expect(404);
    expect(keys.existsBy).toHaveBeenCalledWith({ userId: 9, id });

    keys.update
      .mockResolvedValueOnce({ affected: 1 })
      .mockResolvedValueOnce({ affected: 0 });
    keys.existsBy.mockResolvedValueOnce(true);
    await api()
      .delete(`${keyPath}/${id}`)
      .set('Cookie', session(7))
      .expect(204);
    await api()
      .delete(`${keyPath}/${id}`)
      .set('Cookie', session(7))
      .expect(204);
    expect(keys.update).toHaveBeenLastCalledWith(
      { userId: 7, id, revokedAt: expect.any(Object) as unknown },
      { revokedAt: expect.any(Function) as unknown },
    );
  });

  it('requires a valid active key on public routes even with a session cookie', async () => {
    const id = randomUUID();
    const secret = 'a'.repeat(64);
    const credential = `${id}.${secret}`;
    await api().get(publicPath).set('Cookie', session(7)).expect(401);
    await api()
      .get(publicPath)
      .set('X-API-Key', `${credential}, ${credential}`)
      .expect(401);
    expect(keys.findOne).not.toHaveBeenCalled();

    keys.findOne.mockResolvedValueOnce(null);
    await api().get(publicPath).set('X-API-Key', credential).expect(401);
    keys.findOne.mockResolvedValue({
      userId: 7,
      secretDigest: createHash('sha256').update(secret).digest(),
    });
    await api()
      .get(publicPath)
      .set('X-API-Key', `${id}.${'b'.repeat(64)}`)
      .expect(401);
    hackathons.findAll.mockResolvedValue({ data: [] });
    await api()
      .get(publicPath)
      .set('X-API-Key', credential)
      .expect(200, { data: [] });
    hackathons.findOne.mockResolvedValue({ id: 11 });
    await api()
      .get(`${publicPath}/11`)
      .set('X-API-Key', credential)
      .expect(200, { id: 11 });
    await api()
      .delete(`${publicPath}/1`)
      .set('X-API-Key', credential)
      .expect(501);
    expect(keys.findOne).toHaveBeenCalledWith({
      where: { id, revokedAt: expect.any(Object) as unknown },
      select: { userId: true, secretDigest: true },
    });
  });

  it('passes the key owner to write services and preserves their denial response', async () => {
    const secret = 'c'.repeat(64);
    const credential = `${randomUUID()}.${secret}`;
    keys.findOne.mockResolvedValue({
      userId: 7,
      secretDigest: createHash('sha256').update(secret).digest(),
    });
    const timestamp = '2030-01-01T00:00:00.000Z';
    const dto = {
      title: 'Hackathon',
      organizationName: 'Organizer',
      startAt: timestamp,
      endAt: timestamp,
      phases: [
        'LAUNCH',
        'REGISTRATION',
        'IN_PROGRESS',
        'EVALUATION',
        'FINISHED',
      ].map((phaseName) => ({
        phaseName,
        startAt: timestamp,
        endAt: timestamp,
      })),
    };

    hackathons.create.mockResolvedValue({ id: 11 });
    await api()
      .post(publicPath)
      .set('X-API-Key', credential)
      .set('Cookie', session(99))
      .send(dto)
      .expect(201, { id: 11 });
    expect(hackathons.create).toHaveBeenCalledWith(dto, 7);

    hackathons.replace.mockRejectedValue(new ForbiddenException());
    await api()
      .put(`${publicPath}/11`)
      .set('X-API-Key', credential)
      .send(dto)
      .expect(403);
    expect(hackathons.replace).toHaveBeenCalledWith(11, dto, 7);
  });
});
