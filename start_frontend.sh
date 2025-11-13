#!/bin/bash
# Start frontend server on port 3000
cd "$(dirname "$0")"
python3 -m http.server 3000

