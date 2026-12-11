import {
  Ack,
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Namespace } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { parse } from 'cookie';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import type {
  AuthenticatedSocket,
  AuthenticatedSocketData,
} from './interfaces/socket.interface';
import { JoinRoomDto } from './dto/join-room.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { ChatMember } from './entities/chat-member.entity';
import { IsNull, Repository } from 'typeorm';
import { MessageDto } from './dto/message.dto';
import { ChatService } from './chat.service';
import { LeaveRoomDto } from './dto/leave-room.dto';
import { Message } from './entities/message.entity';
import { User } from '../users/entities/user.entity';
import { PresenceService } from '../presence/presence.service';
import { FriendshipsService } from '../friendships/friendships.service';
import { forwardRef, Inject, ValidationPipe } from '@nestjs/common';

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  constructor(
    private readonly jwtService: JwtService,
    private readonly chatService: ChatService,
    private readonly presenceService: PresenceService,
    @Inject(forwardRef(() => FriendshipsService))
    private readonly friendshipsService: FriendshipsService,
    @InjectRepository(ChatMember)
    private readonly chatMembershipRepository: Repository<ChatMember>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  private readonly validationPipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const messages = errors.flatMap((error) =>
        Object.values(error.constraints ?? {}),
      );
      return new WsException(messages.join(', ') || 'Invalid payload');
    },
  });

  @WebSocketServer()
  server!: Namespace;

  afterInit(server: Namespace) {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    server.use(async (client: AuthenticatedSocket, next) => {
      try {
        const cookieHeader = client.handshake.headers.cookie;
        if (!cookieHeader) {
          return next(new Error('Unauthorized'));
        }

        const cookies = parse(cookieHeader);

        const token = cookies['accessToken'];

        if (!token) {
          return next(new Error('Unauthorized'));
        }

        const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
        const user = await this.userRepository.findOne({
          where: {
            id: payload.sub,
            deletedAt: IsNull(),
          },
        });
        if (!user || payload.tokenVersion !== user.tokenVersion) {
          return next(new Error('Unauthorized'));
        }

        client.data.user = payload;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });
  }

  async handleConnection(client: AuthenticatedSocket) {
    const userId = client.data.user?.sub;

    if (!userId) return;

    const isConnected = this.presenceService.addConnection(userId, client.id);
    await client.join(`presence:${userId}`);

    if (isConnected) {
      const friendIds = (await this.friendshipsService.getFriends(userId)).map(
        (friend) => friend.user.id,
      );

      for (const id of friendIds) {
        this.server.to(`presence:${id}`).emit('user-online', { userId });
      }
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data.user?.sub;

    if (!userId) return;

    const isDisconnected = this.presenceService.removeConnection(
      userId,
      client.id,
    );

    if (isDisconnected) {
      const friendIds = (await this.friendshipsService.getFriends(userId)).map(
        (friend) => friend.user.id,
      );

      for (const id of friendIds) {
        this.server.to(`presence:${id}`).emit('user-offline', { userId });
      }
    }
  }

  @SubscribeMessage('join-chat')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinRoomDto,
    @Ack() ack: (response: { success: boolean; error?: string }) => void,
  ) {
    try {
      const validateData = (await this.validationPipe.transform(data, {
        type: 'body',
        metatype: JoinRoomDto,
      })) as JoinRoomDto;

      const userId = client.data.user?.sub;

      if (!userId) {
        throw new WsException('Unauthorized');
      }

      const membership = await this.chatMembershipRepository.findOne({
        where: {
          user: { id: userId },
          chatRoom: { id: validateData.chatRoomId },
        },
      });

      if (!membership) {
        throw new WsException('You are not a member of this chat room');
      }

      await client.join(`chat:${validateData.chatRoomId}`);

      ack({
        success: true,
      });
    } catch (error) {
      const wsError = error instanceof WsException ? error.getError() : null;

      ack({
        success: false,
        error:
          typeof wsError === 'string' ? wsError : 'Failed to join chat room',
      });
    }
  }

  @SubscribeMessage('send-message')
  async handleMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: MessageDto,
    @Ack()
    ack: (response: {
      success: boolean;
      message?: Message;
      error?: string;
    }) => void,
  ) {
    try {
      const validateData = (await this.validationPipe.transform(data, {
        type: 'body',
        metatype: MessageDto,
      })) as MessageDto;

      const userId = client.data.user?.sub;

      if (!userId) {
        throw new WsException('Unauthorized');
      }

      const savedMessage = await this.chatService.createMessage(
        userId,
        validateData.chatRoomId,
        validateData.content,
      );

      this.server.to(`chat:${validateData.chatRoomId}`).emit('new-message', {
        ...savedMessage,
        chatRoomId: validateData.chatRoomId,
      });

      ack({
        success: true,
        message: savedMessage,
      });
    } catch (error) {
      const wsError = error instanceof WsException ? error.getError() : null;

      ack({
        success: false,
        error: typeof wsError === 'string' ? wsError : 'Failed to send message',
      });
    }
  }

  @SubscribeMessage('leave-chat')
  async handleLeaveChat(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: LeaveRoomDto,
  ) {
    const validateData = (await this.validationPipe.transform(data, {
      type: 'body',
      metatype: LeaveRoomDto,
    })) as LeaveRoomDto;

    await client.leave(`chat:${validateData.chatRoomId}`);
  }

  // Every socket of a user is in their presence room (see handleConnection).
  disconnectUser(userId: number) {
    this.server.in(`presence:${userId}`).disconnectSockets(true);
  }

  async removeUserFromRoom(userId: number, chatRoomId: number) {
    const room = `chat:${chatRoomId}`;

    const sockets = await this.server.in(room).fetchSockets();

    for (const socket of sockets) {
      const socketData = socket.data as AuthenticatedSocketData;
      if (socketData.user?.sub === userId) {
        socket.leave(room);
      }
    }
  }
}
