# CPU Scheduler War Room

A systems-focused scheduling simulator for analyzing CPU dispatch strategies.

## Highlights
- Supports FCFS, SJF, Priority, and Round-Robin scheduling.
- Parses process workloads from editable text input.
- Draws a Gantt chart and computes waiting/turnaround/response metrics.
- Includes CPU utilization and context-segment reporting.

## Input Format
Each line: `id,arrival,burst,priority`

Example: `P1,0,7,2`

## Run
Open `index.html` in a modern browser.
