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
    <div className="min-h-screen bg-[#FFF8F0] text-[#1F140E] p-6 max-w-xl mx-auto">
      <h1 className="text-2xl font-extrabold mb-1 text-[#1F140E]">DineSync Table Games</h1>
      <p className="text-sm text-[#5C493E] mb-6">Play while the kitchen prepares your order</p>
      {statusMsg && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm font-medium">
          {statusMsg}
        </div>
      )}

      {mode === "menu" && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-white border border-orange-200/80 shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-[#1F140E]">Tic Tac Toe</h2>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => socketRef.current?.emit("ttt:create")}
                className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm transition-colors"
              >
                Create Room
              </button>
              <input
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="Room ID"
                className="px-3 py-2.5 rounded-xl bg-[#FFFDF9] border border-orange-200 text-sm text-[#1F140E] flex-1 focus:outline-none focus:border-orange-600"
              />
              <button
                onClick={() => socketRef.current?.emit("ttt:join", { roomId: roomInput })}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm transition-colors"
              >
                Join
              </button>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-orange-200/80 shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-[#1F140E]">Food Trivia Quiz</h2>
            <div className="flex gap-2">
              <button
                onClick={() => socketRef.current?.emit("quiz:create", { playerName: "Host" })}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
              >
                Create Quiz
              </button>
              <button
                onClick={() => socketRef.current?.emit("quiz:join", { roomId: roomInput, playerName: "Guest" })}
                className="px-4 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 font-bold text-sm transition-colors"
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
            <span className="text-sm text-[#7A6355] font-semibold">Room: {tttRoom.roomId}</span>
            <span className="text-sm font-bold text-orange-700">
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
                className="h-20 rounded-xl bg-white border border-orange-200 text-2xl font-black text-orange-700 hover:bg-orange-50 shadow-sm"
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
            <span className="text-sm text-[#7A6355] font-semibold">Room: {quizRoom.roomId}</span>
            {quizRoom.status === "waiting" && (
              <button
                onClick={() => socketRef.current?.emit("quiz:start", { roomId: quizRoom.roomId })}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
              >
                Start Quiz
              </button>
            )}
          </div>

          {quizRoom.status === "playing" && (
            <div className="p-5 rounded-2xl bg-white border border-orange-200/80 shadow-sm space-y-3">
              <p className="font-bold text-[#1F140E]">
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
                      className="p-3 rounded-xl bg-orange-50 hover:bg-orange-600 hover:text-white border border-orange-200 text-left text-sm font-semibold transition-colors"
                    >
                      {opt}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}

          {quizRoom.status === "finished" && (
            <div className="p-5 rounded-2xl bg-white border border-orange-200/80 shadow-sm">
              <h3 className="font-bold text-[#1F140E] mb-2">Final Scores</h3>
              {quizRoom.players.map((p: any) => (
                <div key={p.id} className="flex justify-between text-sm py-1.5 border-b border-orange-100 last:border-0">
                  <span>{p.name}</span>
                  <span className="font-black text-orange-700">{p.score} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
