import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

export interface TicTacToeRoom {
  roomId: string;
  board: (string | null)[];
  players: { id: string; symbol: 'X' | 'O'; disconnected?: boolean }[];
  currentTurn: 'X' | 'O';
  winner: string | null;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface QuizRoom {
  roomId: string;
  players: { id: string; name: string; score: number; disconnected?: boolean }[];
  questions: QuizQuestion[];
  currentQuestionIndex: number;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
}

const DEFAULT_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    question: 'Which Italian dish is traditionally made with Arborio rice?',
    options: ['Lasagna', 'Risotto', 'Gnocchi', 'Ravioli'],
    correctIndex: 1,
  },
  {
    id: 'q2',
    question: 'What is the main ingredient in traditional guacamole?',
    options: ['Tomato', 'Avocado', 'Cucumber', 'Peas'],
    correctIndex: 1,
  },
  {
    id: 'q3',
    question: 'Which spice gives paella its signature yellow color?',
    options: ['Turmeric', 'Paprika', 'Saffron', 'Cumin'],
    correctIndex: 2,
  },
];

@WebSocketGateway({ namespace: '/games', cors: { origin: '*' } })
export class GamesGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(GamesGateway.name);
  private tttRooms = new Map<string, TicTacToeRoom>();
  private quizRooms = new Map<string, QuizRoom>();
  private disconnectTimers = new Map<string, NodeJS.Timeout>();

  handleDisconnect(client: Socket) {
    this.logger.log(`Game client disconnected: ${client.id}`);

    // Mark player disconnected in Tic Tac Toe rooms and schedule safe termination
    for (const [roomId, room] of this.tttRooms.entries()) {
      const player = room.players.find((p) => p.id === client.id);
      if (player && room.status === 'playing') {
        player.disconnected = true;
        this.server.to(roomId).emit('game:player_disconnected', {
          playerId: client.id,
          graceSeconds: 30,
        });
        const timer = setTimeout(() => {
          if (player.disconnected && room.status === 'playing') {
            room.status = 'abandoned';
            const other = room.players.find((p) => p.id !== client.id);
            room.winner = other ? other.symbol : null;
            this.server.to(roomId).emit('ttt:state', room);
            this.server.to(roomId).emit('game:terminated', {
              reason: 'disconnect_timeout',
              roomId,
            });
          }
        }, 30000);
        this.disconnectTimers.set(`${roomId}:${client.id}`, timer);
      }
    }

    // Mark player disconnected in Quiz rooms
    for (const [roomId, room] of this.quizRooms.entries()) {
      const player = room.players.find((p) => p.id === client.id);
      if (player && room.status === 'playing') {
        player.disconnected = true;
        this.server.to(roomId).emit('game:player_disconnected', {
          playerId: client.id,
          graceSeconds: 30,
        });
        const timer = setTimeout(() => {
          if (player.disconnected && room.status === 'playing') {
            const allDisconnected = room.players.every((p) => p.disconnected);
            if (allDisconnected) {
              room.status = 'abandoned';
              this.server.to(roomId).emit('quiz:state', room);
            }
          }
        }, 30000);
        this.disconnectTimers.set(`${roomId}:${client.id}`, timer);
      }
    }
  }

  @SubscribeMessage('game:reconnect')
  handleReconnect(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; previousClientId: string },
  ) {
    const key = `${data.roomId}:${data.previousClientId}`;
    const timer = this.disconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(key);
    }

    const tttRoom = this.tttRooms.get(data.roomId);
    if (tttRoom) {
      const player = tttRoom.players.find((p) => p.id === data.previousClientId);
      if (player) {
        player.id = client.id;
        player.disconnected = false;
        client.join(data.roomId);
        this.server.to(data.roomId).emit('ttt:state', tttRoom);
        return { success: true, room: tttRoom };
      }
    }

    const quizRoom = this.quizRooms.get(data.roomId);
    if (quizRoom) {
      const player = quizRoom.players.find((p) => p.id === data.previousClientId);
      if (player) {
        player.id = client.id;
        player.disconnected = false;
        client.join(data.roomId);
        this.server.to(data.roomId).emit('quiz:state', quizRoom);
        return { success: true, room: quizRoom };
      }
    }

    return { success: false, message: 'Room or player not found' };
  }

  @SubscribeMessage('ttt:create')
  handleTttCreate(@ConnectedSocket() client: Socket) {
    const roomId = `ttt-${Math.random().toString(36).substring(2, 8)}`;
    const room: TicTacToeRoom = {
      roomId,
      board: Array(9).fill(null),
      players: [{ id: client.id, symbol: 'X' }],
      currentTurn: 'X',
      winner: null,
      status: 'waiting',
    };
    this.tttRooms.set(roomId, room);
    client.join(roomId);
    client.emit('ttt:state', room);
    return room;
  }

  @SubscribeMessage('ttt:join')
  handleTttJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const room = this.tttRooms.get(data.roomId);
    if (!room) {
      return { error: 'Room not found' };
    }
    if (room.players.length >= 2) {
      return { error: 'Room is full' };
    }
    room.players.push({ id: client.id, symbol: 'O' });
    room.status = 'playing';
    client.join(data.roomId);
    this.server.to(data.roomId).emit('ttt:state', room);
    return room;
  }

  @SubscribeMessage('ttt:move')
  handleTttMove(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; index: number },
  ) {
    const room = this.tttRooms.get(data.roomId);
    if (!room || room.status !== 'playing') return;

    const player = room.players.find((p) => p.id === client.id);
    if (!player || player.symbol !== room.currentTurn) return;
    if (data.index < 0 || data.index > 8 || room.board[data.index] !== null) return;

    room.board[data.index] = player.symbol;
    const winner = this.checkTttWinner(room.board);
    if (winner) {
      room.winner = winner;
      room.status = 'finished';
    } else if (room.board.every((cell) => cell !== null)) {
      room.winner = 'draw';
      room.status = 'finished';
    } else {
      room.currentTurn = room.currentTurn === 'X' ? 'O' : 'X';
    }

    this.server.to(data.roomId).emit('ttt:state', room);
  }

  private checkTttWinner(board: (string | null)[]): string | null {
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    for (const [a, b, c] of lines) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    return null;
  }

  @SubscribeMessage('quiz:create')
  handleQuizCreate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerName?: string },
  ) {
    const roomId = `quiz-${Math.random().toString(36).substring(2, 8)}`;
    const room: QuizRoom = {
      roomId,
      players: [{ id: client.id, name: data?.playerName || 'Player 1', score: 0 }],
      questions: DEFAULT_QUIZ_QUESTIONS,
      currentQuestionIndex: 0,
      status: 'waiting',
    };
    this.quizRooms.set(roomId, room);
    client.join(roomId);
    client.emit('quiz:state', room);
    return room;
  }

  @SubscribeMessage('quiz:join')
  handleQuizJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; playerName?: string },
  ) {
    const room = this.quizRooms.get(data.roomId);
    if (!room) return { error: 'Room not found' };
    room.players.push({
      id: client.id,
      name: data.playerName || `Player ${room.players.length + 1}`,
      score: 0,
    });
    client.join(data.roomId);
    this.server.to(data.roomId).emit('quiz:state', room);
    return room;
  }

  @SubscribeMessage('quiz:start')
  handleQuizStart(@MessageBody() data: { roomId: string }) {
    const room = this.quizRooms.get(data.roomId);
    if (!room) return;
    room.status = 'playing';
    room.currentQuestionIndex = 0;
    this.server.to(data.roomId).emit('quiz:state', room);
  }

  @SubscribeMessage('quiz:answer')
  handleQuizAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; answerIndex: number },
  ) {
    const room = this.quizRooms.get(data.roomId);
    if (!room || room.status !== 'playing') return;

    const player = room.players.find((p) => p.id === client.id);
    const question = room.questions[room.currentQuestionIndex];
    if (player && question && data.answerIndex === question.correctIndex) {
      player.score += 10;
    }

    if (room.currentQuestionIndex + 1 < room.questions.length) {
      room.currentQuestionIndex += 1;
    } else {
      room.status = 'finished';
    }

    this.server.to(data.roomId).emit('quiz:state', room);
  }
}
