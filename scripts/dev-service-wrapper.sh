#!/usr/bin/env bash
# Wrapper to launch dev-service.sh with proper PATH
export PATH="/c/Program Files/nodejs:/c/Users/septe/.cargo/bin:$PATH"
exec "$@"
