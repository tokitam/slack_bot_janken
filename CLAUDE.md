# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Slack bot application built with the Slack Bolt framework for Node.js. The bot uses Socket Mode for real-time communication with Slack.

## Development Commands

- **Start the bot**: `node app.js`
- **Install dependencies**: `npm install`

## Architecture

- **Main entry point**: `app.js` - Contains all bot functionality and event listeners
- **Framework**: Uses `@slack/bolt` v4.4.0 for Slack integration
- **Connection mode**: Socket Mode (requires `SLACK_APP_TOKEN` and `SLACK_BOT_TOKEN`)

## Bot Features

The bot currently handles:
- App mentions with 'hello' keyword - responds with a greeting
- 'ping' messages - responds with 'pong' in thread

## Environment Variables Required

- `SLACK_BOT_TOKEN` - Bot User OAuth Token
- `SLACK_APP_TOKEN` - App-Level Token (required for Socket Mode)

## Code Structure

All bot logic is contained in a single `app.js` file with event listeners for different Slack events and message patterns.