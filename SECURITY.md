# Security

Please report problems privately to security@freshnow.net, not in a public issue. Include the steps to reproduce.

The tool listens only on this computer, refuses requests from other websites, and won't open private network addresses
unless started with `ALLOW_PRIVATE=1`. It isn't designed to be hosted for other people.

Service keys are stored in `~/.freshnow-seo/keys.json`, readable only by your user account, and are not encrypted. The page
can save or remove a key but never read one. Drafts are written by an AI that has read other websites, so raw HTML and
scripts in them are shown as text, and nothing is published until you press the button.
