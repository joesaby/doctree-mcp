#!/bin/bash

# Build and push the vanilla doctree-mcp base image (multi-platform)
# This image contains only the MCP runtime — no docs.
# Consumers (e.g. sbc-docs) layer docs on top via their own Dockerfile.
#
# Usage: ./scripts/build-and-push.sh [tag]

set -e

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
REGISTRY="containers.cisco.com"
IMAGE_NAME="cloud-calling/doctree-mcp"
TAG=${1:-latest}
FULL_IMAGE="${REGISTRY}/${IMAGE_NAME}:${TAG}"
PLATFORMS="linux/amd64,linux/arm64"
BUILDER_NAME="doctree-mcp-multiplatform"

# Get project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo -e "${YELLOW}🔨 Building and pushing ${FULL_IMAGE}${NC}"
echo -e "${YELLOW}   Platforms: ${PLATFORMS}${NC}"

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
  echo -e "${RED}Error: Docker is not running${NC}"
  exit 1
fi

# Ensure buildx builder exists with multi-platform support
if ! docker buildx inspect "${BUILDER_NAME}" > /dev/null 2>&1; then
  echo -e "${YELLOW}Creating buildx builder '${BUILDER_NAME}'...${NC}"
  docker buildx create --name "${BUILDER_NAME}" --driver docker-container --use
else
  docker buildx use "${BUILDER_NAME}"
fi

# Build and push multi-platform image
echo -e "${YELLOW}Building Docker image for ${PLATFORMS}...${NC}"
cd "${PROJECT_ROOT}"
docker buildx build \
  --platform "${PLATFORMS}" \
  -t "${FULL_IMAGE}" \
  --push \
  .

echo -e "${GREEN}✅ Build and push complete!${NC}"
echo -e "${GREEN}Image: ${FULL_IMAGE}${NC}"
echo -e "${GREEN}Platforms: ${PLATFORMS}${NC}"
