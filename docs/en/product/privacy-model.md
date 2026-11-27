# Privacy Model

MaskRail is designed around one practical promise: sensitive content should stay where you already have it, either in the browser runtime or in local files.

## Data Handling

- Studio runs in the browser for human-driven redaction of text inputs.
- Studio disables spell checking, autocorrect, and automatic capitalization for sensitive text inputs.
- CLI reads local files and writes local sanitized outputs.
- MCP exposes file-path tools for local text-file scanning and redaction.

## Raw Content Rule

Raw sensitive content should stay in the browser runtime or local files.

Browser extensions may still read page content, and enhanced spell checking can be implemented as a remote browser service. Review extensions and browser settings before processing real sensitive content.

CLI and MCP outputs may include:

- input and output paths
- finding counts
- risk counts
- rule summaries
- sanitized output paths

They must not include:

- raw matched values
- original file contents
- binary or visual content that requires remote inspection
