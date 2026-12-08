import uuid
from collections import defaultdict
from fastapi import WebSocket


class ConnectionManager:
    """
    Manages active WebSocket connections per user_id.
    Supports multiple open browser tabs per user.
    """

    def __init__(self) -> None:
        self.active_connections: dict[uuid.UUID, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections[user_id].add(websocket)

    def disconnect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        sockets = self.active_connections.get(user_id)
        if not sockets:
            return
        sockets.discard(websocket)
        if not sockets:
            self.active_connections.pop(user_id, None)

    async def send_to_user(self, user_id: uuid.UUID, payload: dict) -> None:
        sockets = list(self.active_connections.get(user_id, []))
        dead_sockets: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead_sockets.append(ws)
        for ws in dead_sockets:
            self.disconnect(user_id, ws)

    async def broadcast_to_users(
        self, user_ids: set[uuid.UUID], payload: dict
    ) -> None:
        for uid in user_ids:
            await self.send_to_user(uid, payload)


ws_manager = ConnectionManager()