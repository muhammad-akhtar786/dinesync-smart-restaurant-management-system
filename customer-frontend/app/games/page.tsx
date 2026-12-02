"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function GamesPage() {
  const socketRef = useRef<Socket | null>(null);
  const [mode, setMode] = useState<"menu" | "ttt" | "quiz">("menu");
  const [roomInput, setRoomInput] = useState("");
  const [tttRoom, setTttRoom] = useState<any>(null);
  const [quizRoom, setQuizRoom] = useState<any>(null);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    const socket = io(`${SOCKET_URL}/games`, { transports: ["websocket"] });
    socketRef.current = socket;

    socket.on("ttt:state", (room) => {
      setTttRoom(room);
      setMode("ttt");
    });

    socket.on("quiz:state", (room) => {
      setQuizRoom(room);
      setMode("quiz");
    });

    socket.on("game:player_disconnected", ({ graceSeconds }) => {
      setStatusMsg(`Opponent disconnected. Waiting ${graceSeconds}s for reconnect...`);
    });

    socket.on("game:terminated", ({ reason }) => {
      setStatusMsg(`Game ended safely (${reason}).`);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <div className="min-h-screen bg-neutral-950 text-white p-6 max-w-xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">DineSync Table Games</h1>
      {statusMsg && (
        <div className="mb-4 p-3 rounded bg-amber-900/50 border border-amber-600 text-sm">
          {statusMsg}
        </div>
      )}

      {mode === "menu" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
            <h2 className="text-lg font-semibold">Tic Tac Toe</h2>
            <div className="flex gap-2">
              <button
                onClick={() => socketRef.current?.emit("ttt:create")}
                className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 font-medium"
              >
                Create Room
              </button>
              <input
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="Room ID"
                className="px-3 py-2 rounded bg-neutral-800 border border-neutral-700 text-sm flex-1"
              />
              <button
                onClick={() => socketRef.current?.emit("ttt:join", { roomId: roomInput })}
                className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 font-medium"
              >
                Join
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
            <h2 className="text-lg font-semibold">Food Trivia Quiz</h2>
            <div className="flex gap-2">
              <button
                onClick={() => socketRef.current?.emit("quiz:create", { playerName: "Host" })}
                className="px-4 py-2 rounded bg-purple-600 hover:bg-purple-500 font-medium"
              >
                Create Quiz
              </button>
              <button
                onClick={() => socketRef.current?.emit("quiz:join", { roomId: roomInput, playerName: "Guest" })}
                className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-medium"
              >
                Join Quiz
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === "ttt" && tttRoom && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-sm text-neutral-400">Room: {tttRoom.roomId}</span>
            <span className="text-sm font-medium">
              {tttRoom.winner
                ? tttRoom.winner === "draw"
                  ? "Draw!"
                  : `Winner: ${tttRoom.winner}`
                : `Turn: ${tttRoom.currentTurn}`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
            {tttRoom.board.map((cell: string | null, idx: number) => (
              <button
                key={idx}
                onClick={() =>
                  socketRef.current?.emit("ttt:move", {
                    roomId: tttRoom.roomId,
                    index: idx,
                  })
                }
                className="h-20 rounded-lg bg-neutral-900 border border-neutral-700 text-2xl font-bold hover:bg-neutral-800"
              >
                {cell}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === "quiz" && quizRoom && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-sm text-neutral-400">Room: {quizRoom.roomId}</span>
            {quizRoom.status === "waiting" && (
              <button
                onClick={() => socketRef.current?.emit("quiz:start", { roomId: quizRoom.roomId })}
                className="px-3 py-1 rounded bg-emerald-600 text-sm"
              >
                Start Quiz
              </button>
            )}
          </div>

          {quizRoom.status === "playing" && (
            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="font-medium">
                {quizRoom.questions[quizRoom.currentQuestionIndex]?.question}
              </p>
              <div className="grid grid-cols-1 gap-2">
                {quizRoom.questions[quizRoom.currentQuestionIndex]?.options.map(
                  (opt: string, idx: number) => (
                    <button
                      key={idx}
                      onClick={() =>
                        socketRef.current?.emit("quiz:answer", {
                          roomId: quizRoom.roomId,
                          answerIndex: idx,
                        })
                      }
                      className="p-2 rounded bg-neutral-800 hover:bg-neutral-700 text-left text-sm"
                    >
                      {opt}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}

          {quizRoom.status === "finished" && (
            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
              <h3 className="font-semibold mb-2">Final Scores</h3>
              {quizRoom.players.map((p: any) => (
                <div key={p.id} className="flex justify-between text-sm py-1">
                  <span>{p.name}</span>
                  <span className="font-bold">{p.score} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
