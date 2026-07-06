# SIPONGI Hotspot Telegram Bot

A Telegram bot designed to fetch, process, and report hotspot data for a specific province (default: Jambi) in Indonesia. The bot integrates with the SIPONGI API and the Ministry of Environment and Forestry's (KLHK) Web Feature Service (WFS) to provide detailed fire hotspot information, including spatial consolidation maps and concession area (Area PT) intersections.

## Features

*   **Real-time & Historical Data Retrieval:** Fetches hotspot data from the SIPONGI API. Supports querying data for the last 24 hours, specific dates, or custom date ranges.
*   **Spatial Analysis (WFS Integration):** Automatically checks each hotspot coordinate against the KLHK GeoServer to determine if the fire is located within a registered concession area (Area PT).
*   **Consolidated Map Generation:** Utilizes Puppeteer to render an interactive map (`map.html`) and captures a consolidated screenshot of all detected hotspots within the requested period.
*   **Automated Reporting (CSV):** Generates and sends a detailed CSV report for every query. The report includes Province, Regency, Subdistrict, Village, Date, Time, Satellite, Confidence Level, Coordinates, Concession Area Name, and a direct Google Maps link.
*   **Statistical Summaries:** Provides aggregate statistics based on confidence levels (High, Medium, Low) and satellite sources (e.g., NASA-MODIS, NASA-SNPP, NASA-NOAA20).
*   **Automated Daily Backup:** Includes a cron job that runs daily at 23:30 WIB to fetch and store the last 24 hours of hotspot data into local JSON files.
*   **In-Memory Caching:** Implements a TTL-based caching mechanism to minimize redundant API calls and improve response times for repetitive queries.

## Prerequisites

Before running the bot, ensure you have the following installed:

*   Node.js (v18 or higher recommended)
*   Google Chrome (required by Puppeteer for map rendering)

## Installation

1.  Clone the repository or download the source code.
2.  Install the required dependencies:
    ```bash
    npm install
    ```
3.  Configure the environment variables. Open `config.js` and update the following values if necessary:
    *   `TOKEN`: Your Telegram Bot API token.
    *   `CHROME_PATH`: The absolute path to your Google Chrome executable.
    *   `PROVINSI_ID`: The SIPONGI province ID (default is "7" for Jambi).
    *   `PROVINSI_NAMA`: The name of the province (default is "Jambi").

## Usage

Start the bot using the following command:

```bash
node index.js
```

For production environments, it is recommended to use a process manager like PM2:

```bash
npm install -g pm2
pm2 start index.js --name "bot-hotspot"
pm2 save
```

## Telegram Commands

Users can interact with the bot using the following commands:

### `/hotspot`
Retrieves detailed hotspot data, a consolidated map, and a CSV report.
*   `/hotspot`: Last 24 hours.
*   `/hotspot hari_ini`: Today's data.
*   `/hotspot kemarin`: Yesterday's data.
*   `/hotspot YYYY-MM-DD`: Data for a specific date (e.g., `/hotspot 2026-06-01`).
*   `/hotspot YYYY-MM-DD YYYY-MM-DD`: Data for a specific date range (e.g., `/hotspot 2026-06-01 2026-06-07`).

### `/ringkasan`
Retrieves a statistical summary of the hotspots, followed by the consolidated map and CSV report.
*   `/ringkasan`: Today's data (default).
*   Accepts the same date arguments as the `/hotspot` command.

### Administrative Commands
*   `/simpan`: Manually triggers the data saving process for the current day.

## Architecture & Code Structure

The project has been refactored into modular components for better maintainability:

*   `index.js`: Main entry point. Handles Telegram bot setup, command routing, and cron job scheduling.
*   `api.js`: Service layer for managing HTTP requests to the SIPONGI API and GeoServer WFS.
*   `hotspotHandler.js`: Core logic for orchestrating the map generation, WFS lookups, text formatting, and CSV creation for Telegram responses.
*   `mapGenerator.js`: Handles headless browser operations (Puppeteer) to capture the consolidated map screenshot.
*   `storage.js`: Manages reading and writing daily hotspot data to the local file system (`data/` directory).
*   `cache.js`: Implements the TTL-based in-memory caching system.
*   `utils.js`: Contains pure utility functions for date manipulation, data parsing, and CSV formatting.
*   `config.js`: Centralized configuration file.

## Testing

The project uses Jest for unit testing. The test suite covers utility functions and the caching mechanism.

To run the tests:

```bash
npm test
```
