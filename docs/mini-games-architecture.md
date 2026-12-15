# Focoya Multiplayer Mini-Games — Kiến trúc Shared Game Engine

## Tổng quan

Tab **Giải trí (`/games`)** mở rộng Focoya thành một sảnh mini-game 1v1 thời gian thực gồm **15 trò chơi** được xây dựng trên một **Shared Game Engine** dùng chung hạ tầng xác thực JWT, STOMP over WebSocket (`/ws-room`), phòng chơi tạm thời in-memory, và các thành phần giao diện thống nhất theo `DESIGN.md`.

### Nguyên tắc thiết kế
- **Không thay đổi database schema**: Toàn bộ phòng chơi và trạng thái trận đấu lưu tạm thời trong bộ nhớ với `ReentrantLock` theo từng phòng; tự động dọn phòng trống sau 5 phút, tối đa 2 phòng mở/host và 500 phòng toàn hệ thống.
- **Tách lớp rõ ràng**:
  - `GameRoomRegistry` & `GameSessionService`: Quản lý vòng đời phòng, ghế ngồi (`P1`/`P2`/tối đa 6 khán giả), timeout lượt/phase, grace period mất kết nối 15 giây, dọn ghế rớt mạng khi ván kết thúc, chống lặp action (`clientActionId`), chat trong bàn (giới hạn 50 tin, rate limit 5 tin/10 giây).
  - `GameEngine`: Hợp đồng thuần cho từng trò chơi (cả `TURN_BASED` và `SIMULTANEOUS`), chỉ xử lý luật, validate nước đi, tính điểm và chiếu view công khai.
  - `StompSecurityInterceptor` & `OutboundPresenceGuard`: Kiểm soát quyền truy cập `/app/games/{roomId}/*`, `/topic/games/{roomId}/*`, `/user/queue/game`, đồng thời ngăn lộ `inviteCode` và ngăn phát `GAME_STATE` của các game có `hiddenState == true` lên topic công khai.
- **Tương thích ngược**: Toàn bộ route và API của Caro (`/api/games/caro/**`, `/games/caro/:roomId`) vẫn hoạt động bình thường; `GomokuGameEngine` tái sử dụng trực tiếp `CaroRulesEngine`.

---

## Danh sách 15 mini-game & Nguồn logic tham khảo

| Slug ID | Tên trò chơi | Chế độ | Hidden State | Nguồn logic tham khảo |
|---|---|---|---|---|
| `gomoku` | Cờ Caro 15×15 | `TURN_BASED` | Không | Focoya `CaroRulesEngine` |
| `connect-four` | Nối 4 (Connect Four) | `TURN_BASED` | Không | `kenrick95/c4` |
| `dots-and-boxes` | Nối ô vuông | `TURN_BASED` | Không | `kaokai-ui/dots-and-boxes` |
| `reversi` | Cờ lật (Reversi) | `TURN_BASED` | Không | `tridpt/TwoPlayerGames` |
| `battleship` | Bắn thuyền (Battleship) | `TURN_BASED` | Có | `kbennett2000/lan-games` |
| `number-race` | Đua tìm số 1–25 | `SIMULTANEOUS` | Không | `off-border/schulte` |
| `reaction-battle` | Đấu phản xạ | `SIMULTANEOUS` | Không | `assishmoncs/battlebox` |
| `math-duel` | Đấu tính nhẩm | `SIMULTANEOUS` | Có | `assishmoncs/battlebox` |
| `memory-match` | Lật thẻ (Memory Match) | `TURN_BASED` | Có | `assishmoncs/battlebox` |
| `bulls-and-cows` | Đoán mã số | `TURN_BASED` | Có | `tridpt/TwoPlayerGames` |
| `mancala` | Ô Ăn Quan (Mancala) | `TURN_BASED` | Không | `moparisthebest/mancala` / `son-of-mountain/Mancala` |
| `ultimate-ttt` | Caro Siêu Cấp (Ultimate 3×3) | `TURN_BASED` | Không | `isstiaung/MetaTicTacToe` / `plss12/pyplai-web` |
| `checkers` | Cờ Đam (Checkers) | `TURN_BASED` | Không | `SeanPrice13/CheckersJS` / `Thiveyan/Checkers` |
| `hex` | Cờ Lục Giác (Hex 9×9) | `TURN_BASED` | Không | `antfu/hex-game` / `michelebucelli/hex-game` |
| `word-duel` | Đấu Chữ (Wordle 1v1) | `SIMULTANEOUS` | Có | `o-ohst/mordle` |

---

## Bảo mật Hidden State

Đối với các game có thông tin ẩn (`battleship`, `memory-match`, `math-duel`, `bulls-and-cows`, `word-duel`):
1. Engine trả về `hasHiddenState() == true`.
2. `GameSessionService` không phát `GAME_STATE` lên `/topic/games/{roomId}/state`. Thay vào đó, mọi cập nhật trạng thái đều được chiếu riêng qua `engine.toPublicView(state, viewerSlot)` cho từng người tham gia (`P1`, `P2`, hoặc `null` với khán giả) và gửi qua `/user/queue/game` theo đúng `sessionId`.
3. `OutboundPresenceGuard` kiểm tra tường minh `hiddenState == false` cho mọi `GAME_STATE` đi qua `/topic/games/{roomId}/state`.

---

## Cấu trúc mã nguồn chính

### Backend (`backend/study-room-backend/src/main/java/com/lofi/studyroombackend/game/`)
- `engine/GameEngine.java`, `engine/GameEngineCatalog.java`, `engine/GameRoomRegistry.java`, `engine/GameSessionService.java`
- `engine/GameRoomController.java` (`/api/games/catalog`, `/api/games/rooms`, `/api/games/rooms/{roomId}`, `/api/games/rooms/join-by-code`)
- `engine/GameStompController.java` (`/app/games/{roomId}/join|leave|seat|ready|action|resign|rematch|chat`)
- `games/*.java`: 15 `@Component` triển khai `GameEngine`.

### Frontend (`frontend/src/features/games/`)
- `engine/`: `gameTypes.ts`, `gameCatalog.ts`, `gameApi.ts`, `gameQueries.ts`, `gameAccess.ts`, `gameRealtime.ts`, `gameSound.ts`
- `components/`: `GameThumbnails.tsx`, `GameCard.tsx`, `GameRoomList.tsx`, `GamePlayerCard.tsx`, `GameResultModal.tsx`, `GameChatBox.tsx`
- `boards/`: 15 component bàn cờ riêng biệt + `boardRegistry.tsx`
- Pages: `GamesHubPage.tsx` (`/games`), `GameLobbyPage.tsx` (`/games/:gameType`), `GameRoomPage.tsx` (`/games/:gameType/:roomId`)

---

## Hướng dẫn thêm một mini-game mới

1. **Backend**:
   - Thêm giá trị mới vào `GameType.java` (với slug URL).
   - Tạo class `@Component` trong `game/games/` implement `GameEngine`:
     - Khai báo `catalogEntry()` (tên, nhóm, mô tả, `GameMode`, danh sách `allowedTurnSeconds`).
     - Thiết lập `hasHiddenState()` là `true` nếu có dữ liệu bí mật theo từng người chơi.
     - Cài `createInitialState`, `applyAction`, `onTimeout`, `toPublicView`, và `currentTurn` (trả `null` nếu là `SIMULTANEOUS`).
   - `GameEngineCatalog` tự động nhận diện bean mới qua Spring DI.
2. **Frontend**:
   - Bổ sung slug vào `GAME_TYPES` trong `engine/gameTypes.ts` và metadata hiển thị vào `STATIC_GAME_CATALOG` / `ORDERED_GAME_LIST` trong `engine/gameCatalog.ts`.
   - Thêm SVG thumbnail vào `components/GameThumbnails.tsx`.
   - Tạo component `<NewGameBoard />` nhận `GameBoardProps` trong `boards/` và đăng ký vào `boards/boardRegistry.tsx`.
3. **Kiểm thử**:
   - Thêm test engine vào `GameEnginesUnitTest.java` (kiểm tra thắng/thua/hòa và ẩn thông tin bí mật nếu có).
   - Chạy `.\mvnw.cmd test`, `npm run test:games`, `npm run lint`, và `npm run build`.
