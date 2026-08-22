import asyncio
import json
import logging
from collections import defaultdict
from typing import AsyncGenerator

logger = logging.getLogger("archaeon.workflow_stream_service")

class WorkflowStreamService:
    # Maps workflow_id -> list of asyncio.Queue
    _listeners = defaultdict(list)
    _lock = asyncio.Lock()

    @classmethod
    async def publish_event(
        cls, 
        workflow_id: str, 
        event_type: str, 
        status: str, 
        message: str
    ):
        """
        Publish an event to all active listeners for the given workflow_id.
        """
        event_payload = {
            "event": event_type,
            "status": status,
            "message": message
        }
        
        async with cls._lock:
            queues = cls._listeners.get(workflow_id, [])
            if not queues:
                logger.debug(f"No active listeners for workflow {workflow_id}")
                return
                
            logger.info(f"Publishing {event_type} event to {len(queues)} listener(s) on workflow {workflow_id}: {message}")
            for q in list(queues):
                try:
                    q.put_nowait(event_payload)
                except Exception as e:
                    logger.warning(f"Failed to queue event for workflow {workflow_id}: {e}")

    @classmethod
    async def subscribe(cls, workflow_id: str) -> AsyncGenerator[str, None]:
        """
        Subscribe to Server-Sent Events for a specific workflow session.
        Yields formatted SSE strings.
        """
        q = asyncio.Queue()
        
        async with cls._lock:
            cls._listeners[workflow_id].append(q)
            
        logger.info(f"Client subscribed to workflow stream: {workflow_id}")
        
        try:
            # Yield initial connection heartbeat/state
            yield f"event: CONNECTED\ndata: {json.dumps({'status': 'CONNECTED', 'message': 'Subscribed to workflow stream'})}\n\n"
            
            while True:
                # Wait for next event
                event = await q.get()
                
                # Format as Server-Sent Event standard
                yield f"event: {event['event']}\ndata: {json.dumps({'status': event['status'], 'message': event['message']})}\n\n"
                
        except asyncio.CancelledError:
            logger.info(f"Client disconnected from workflow stream: {workflow_id}")
        finally:
            # Clean up subscriber
            async with cls._lock:
                if workflow_id in cls._listeners:
                    if q in cls._listeners[workflow_id]:
                        cls._listeners[workflow_id].remove(q)
                    if not cls._listeners[workflow_id]:
                        del cls._listeners[workflow_id]
