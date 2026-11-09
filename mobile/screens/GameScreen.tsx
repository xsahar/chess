import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Chess, type Square } from "chess.js";

import ChessBoard from "../components/ChessBoard";
import GameOverModal from "../components/GameOverModal";
import MoveHistoryModal from "../components/MoveHistoryModal";
import { colors } from "../theme/colors";
import { SERVER_URL } from "../config";
import { takeGameSocketHandoff } from "../network/gameSocketHandoff";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Game">;
type PlayerColor = "white" | "black";
type PromotionPiece = "q" | "r" | "b" | "n";

type PromotionSelection = {
  from: Square;
  to: Square;
};

const PROMOTION_OPTIONS: {
  piece: PromotionPiece;
  label: string;
}[] = [
    { piece: "q", label: "Queen" },
    { piece: "r", label: "Rook" },
    { piece: "b", label: "Bishop" },
    { piece: "n", label: "Knight" },
  ];

export default function GameScreen({ route, navigation }: Props) {
  const { playerID, roomCode } = route.params ?? {};

  const socketRef = useRef<WebSocket | null>(null);
  const gameRef = useRef(new Chess());
  const pendingMove = useRef<string | null>(null);
  const gameEndedRef = useRef(false);

  const [, setFen] = useState(gameRef.current.fen());
  const [color, setColor] = useState<PlayerColor | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] =
    useState<PromotionSelection | null>(null);

  const [status, setStatus] = useState("Joining game...");
  const [history, setHistory] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const [finished, setFinished] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [gameOverReason, setGameOverReason] = useState("");

  function refreshBoard() {
    setFen(gameRef.current.fen());
    setHistory(gameRef.current.history());
  }

  useEffect(() => {
    let active = true;

    gameRef.current = new Chess();
    console.log("King:", gameRef.current.get("e8"));
console.log("Queen:", gameRef.current.get("d8"));
    pendingMove.current = null;
    gameEndedRef.current = false;

    setFen(gameRef.current.fen());
    setHistory([]);
    setSelected(null);
    setPromotion(null);
    setColor(null);
    setConnected(false);
    setFinished(false);
    setGameOverReason("");
    setStatus("Joining game...");

    const handoff = takeGameSocketHandoff();
    const endpoint = roomCode
      ? `${SERVER_URL}/rooms/public/${roomCode}`
      : `${SERVER_URL}/rooms/${playerID}`;

    const socket = handoff?.socket ?? new WebSocket(endpoint);

    socketRef.current = socket;

    socket.onopen = () => {
      if (active) {
        setStatus("Waiting for both players...");
      }
    };

    function handleServerMessage(message: string) {
      if (!active) return;

      console.log("Server:", message);

      // Player color assignment
      if (message === "white" || message === "black") {
        setColor(message);
        setConnected(true);
        setStatus("Game started!");
        return;
      }

      // Server confirms our move
      if (message.startsWith("move_ok:")) {
        const confirmedMove = message.slice("move_ok:".length);

        if (pendingMove.current === confirmedMove) {
          pendingMove.current = null;

          setStatus("");
        } else {
          setStatus("Move confirmation mismatch");
          setFinished(true);
          setConnected(false);
        }

        return;
      }

      // Server rejects our move
      if (message.startsWith("invalid_move:")) {
        if (pendingMove.current) {
          gameRef.current.undo();
          pendingMove.current = null;
          refreshBoard();
        }

        setSelected(null);
        setPromotion(null);
        setStatus("Move rejected. Please try again.");
        return;
      }

      // Opponent disconnects
      if (message === "opponent_disconnected") {
        gameEndedRef.current = true;

        setStatus("Opponent disconnected");
        setFinished(true);
        setConnected(false);
        return;
      }

      // Game over
      if (message.startsWith("game_over:")) {
        gameEndedRef.current = true;

        const parts = message.split(":");
        const outcome = parts[1];
        const method = parts.slice(2).join(":");

        if (outcome === "1-0") {
          setStatus("Game Over — White wins!");
        } else if (outcome === "0-1") {
          setStatus("Game Over — Black wins!");
        } else if (outcome === "1/2-1/2") {
          setStatus("Game Over — Draw!");
        } else {
          setStatus("Game Over");
        }

        if (method) {
  setGameOverReason(method);
}

        setFinished(true);
        setConnected(false);
        return;
      }

      // Room join error
      if (message.startsWith("join_error:")) {
        gameEndedRef.current = true;

        setStatus(message.slice("join_error:".length));
        setConnected(false);
        setFinished(true);
        return;
      }

      // Opponent's move
      try {
        gameRef.current.move({
          from: message.slice(0, 2),
          to: message.slice(2, 4),
          promotion: message[4] || "q",
        });

        setSelected(null);
        setPromotion(null);
        refreshBoard();

        if (gameRef.current.isGameOver()) {
          // Wait for the backend's official result.
          setStatus("Waiting for game result...");
        } else {
          setStatus("");
        }
      } catch (error) {
        console.log("Could not apply opponent move:", error);

        setStatus("Board synchronization error");
        setFinished(true);
        setConnected(false);
      }
    }

    socket.onmessage = event => {
      handleServerMessage(String(event.data));
    };

    socket.onerror = error => {
      console.log("Game WebSocket error:", error);

      if (active && !gameEndedRef.current) {
        setStatus("Connection error");
      }
    };

    socket.onclose = () => {
      if (!active) return;

      setConnected(false);
      setFinished(true);

      if (!gameEndedRef.current) {
        setStatus("Connection lost. Game ended.");
      }
    };

    if (handoff) {
      handleServerMessage(handoff.color);
      handoff.messages.forEach(handleServerMessage);
    }

    return () => {
      active = false;

      socket.close();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [playerID, roomCode]);

  // Send an ordinary move or a promotion move.
  function sendMove(
    from: Square,
    to: Square,
    promotionPiece: PromotionPiece = "q"
  ) {
    const socket = socketRef.current;

    if (
      !color ||
      !connected ||
      finished ||
      pendingMove.current ||
      !socket ||
      socket.readyState !== WebSocket.OPEN
    ) {
      return;
    }

    const game = gameRef.current;
    const myColor = color === "white" ? "w" : "b";

    if (game.turn() !== myColor) return;

    try {
      const played = game.move({
        from,
        to,
        promotion: promotionPiece,
      });

      const moveText =
        played.from + played.to + (played.promotion || "");

      pendingMove.current = moveText;

      try {
        socket.send(moveText);
      } catch (error) {
        game.undo();
        pendingMove.current = null;
        refreshBoard();
        setStatus("Failed to send move.");
        return;
      }

      setSelected(null);
      setPromotion(null);

      refreshBoard();
      setStatus("Move sent. Waiting for confirmation...");
    } catch (error) {
      console.log("Move error:", error);
      setStatus("Unable to make that move.");
    }
  }

  function handleSquarePress(square: Square) {
    if (
      !color ||
      !connected ||
      finished ||
      pendingMove.current ||
      promotion
    ) {
      return;
    }

    const game = gameRef.current;
    const myColor = color === "white" ? "w" : "b";

    // Players may only move on their own turn.
    if (game.turn() !== myColor) return;

    const piece = game.get(square);

    // Select or switch between your pieces.
    if (piece?.color === myColor) {
      setSelected(current =>
        current === square ? null : square
      );
      return;
    }

    if (!selected) return;

    const legalMoves = game.moves({
      square: selected,
      verbose: true,
    });

    const move = legalMoves.find(
      candidate => candidate.to === square
    );

    if (!move) {
      setSelected(null);
      return;
    }

    // Ask which piece to promote to.
    if (move.promotion) {
      setPromotion({
        from: selected,
        to: square,
      });
      return;
    }

    sendMove(selected, square);
  }

  const game = gameRef.current;

  const myTurn = color
    ? game.turn() === (color === "white" ? "w" : "b")
    : false;

  const isGameResult =
    finished && status.startsWith("Game Over");

  const result: "win" | "lose" | "draw" =
    status.includes("Draw")
      ? "draw"
      : (status.includes("White wins") && color === "white") ||
        (status.includes("Black wins") && color === "black")
        ? "win"
        : "lose";

  const lastMove = history.length
    ? history[history.length - 1]
    : null;

  const opponentColor =
    color === "white" ? "Black" : "White";

  const turnLabel = finished
    ? "Game ended"
    : !connected
      ? "Connecting..."
      : myTurn
        ? "Your turn"
        : "Opponent's turn";

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Opponent */}
        <View style={styles.playerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarIcon}>♟</Text>
          </View>

          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>Opponent</Text>
            <Text style={styles.playerDetail}>
              {color ? `${opponentColor} pieces` : "Connecting..."}
            </Text>
          </View>

          <View style={styles.connectionBadge}>
            <View
              style={[
                styles.connectionDot,
                !connected && styles.connectionDotInactive,
              ]}
            />
            <Text style={styles.connectionText}>
              {finished ? "Ended" : connected ? "Online" : "Waiting"}
            </Text>
          </View>
        </View>

        {/* Turn indicator */}
        <View style={styles.turnBar}>
          <View style={styles.turnDot} />
          <Text style={styles.turnText}>{turnLabel}</Text>
        </View>

        {/* Chessboard */}
        <View style={styles.boardContainer}>
          <ChessBoard
            game={game}
            color={color || "white"}
            selected={selected}
            onSquarePress={handleSquarePress}
          />
        </View>

        {/* Player */}
        <View style={styles.playerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarIcon}>♞</Text>
          </View>

          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>You</Text>
            <Text style={styles.playerDetail}>
              {color
                ? `${color === "white" ? "White" : "Black"} pieces`
                : "Connecting..."}
            </Text>
          </View>

          <Text style={styles.yourSide}>YOUR SIDE</Text>
        </View>

        {/* Connection and game messages */}
        {!!status &&
          (finished ||
            !connected ||
            status.includes("error") ||
            status.includes("rejected") ||
            status.includes("mismatch") ||
            status.includes("Failed") ||
            status.includes("Unable")) && (
            <View style={styles.statusBox}>
              <Text style={styles.statusText}>{status}</Text>
            </View>
          )}

        {/* Pawn promotion */}
        {promotion && !finished && (
          <View style={styles.promotionBox}>
            <Text style={styles.promotionTitle}>
              Promote your pawn
            </Text>

            <View style={styles.promotionRow}>
              {PROMOTION_OPTIONS.map(option => (
                <Pressable
                  key={option.piece}
                  style={({ pressed }) => [
                    styles.promotionButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={() =>
                    sendMove(
                      promotion.from,
                      promotion.to,
                      option.piece
                    )
                  }
                >
                  <Text style={styles.promotionText}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={() => {
                setPromotion(null);
                setSelected(null);
              }}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        )}

        {/* Last move and History button */}
        <View style={styles.historyBar}>
          <View style={styles.lastMoveSection}>
            <Text style={styles.sectionLabel}>LAST MOVE</Text>
            <Text style={styles.lastMoveText}>
              {lastMove || "No moves yet"}
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.historyButton,
              pressed && styles.pressed,
            ]}
            onPress={() => setHistoryVisible(true)}
          >
            <Text style={styles.historyButtonText}>
              History
            </Text>
          </Pressable>
        </View>

        {finished && (
          <Pressable
            style={styles.playAgainButton}
            onPress={() => navigation.replace("WaitingRoom", { mode: "quick" })}
          >
            <Text style={styles.playAgainText}>
              Find New Match
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <MoveHistoryModal
        visible={historyVisible}
        moves={history}
        onClose={() => setHistoryVisible(false)}
      />

      <GameOverModal
        visible={isGameResult}
        result={result}
        reason={gameOverReason}
        onPlayAgain={() => navigation.replace("WaitingRoom", { mode: "quick" })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 20,
    gap: 14,
  },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarIcon: {
    fontSize: 27,
    color: colors.primary,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  playerDetail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  connectionBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  connectionDotInactive: {
    backgroundColor: colors.textMuted,
  },
  connectionText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  turnBar: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
  },
  turnDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  turnText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primaryLight,
  },
  boardContainer: {
    width: "100%",
    alignItems: "center",
  },
  statusBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusText: {
    textAlign: "center",
    color: colors.textSecondary,
    fontSize: 13,
  },
  yourSide: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: colors.primary,
  },
  historyBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lastMoveSection: {
    flex: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: colors.textMuted,
  },
  lastMoveText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginTop: 5,
  },
  historyButton: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  historyButtonText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 14,
  },
  promotionBox: {
    padding: 16,
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
  },
  promotionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  promotionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  promotionButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
  },
  promotionText: {
    color: colors.primaryLight,
    fontWeight: "700",
  },
  cancelText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  playAgainButton: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  playAgainText: {
    color: colors.background,
    fontWeight: "800",
    fontSize: 16,
  },
  pressed: {
    opacity: 0.75,
  },
});
