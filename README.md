# WebTerminal

A web-based terminal with 100+ commands, ASCII art generation, and script execution.

## Features

- **100+ Commands**: Math, text manipulation, encoding, games, and more
- **ASCII Art Generation**: Convert images from URLs to ASCII art
- **Script Execution**: Run scripts from URLs with `srt` command
- **Wait Command**: Pause script execution with `wait` command
- **User Sessions**: Login system with username display
- **Command History**: Navigate with arrow keys
- **Auto-complete**: Press Tab to auto-complete commands

## Commands Overview

### Help & Info
- `help [page]` - Show available commands (10 per page)
- `man <command>` - Show manual for a command
- `version` - Show version info
- `about` - About this terminal
- `whoami` - Show current username

### Math Operations
- `calc <expression>` - Calculate expression
- `add`, `sub`, `mul`, `div`, `mod`, `pow` - Basic operations
- `sqrt`, `abs`, `round`, `floor`, `ceil` - Number functions
- `sin`, `cos`, `tan`, `log`, `exp` - Math functions
- `pi`, `e` - Constants

### Random & Generators
- `random [min] [max]` - Random number
- `uuid` - Generate UUID
- `password [length]` - Generate password
- `dice [sides] [count]` - Roll dice
- `fibonacci [n]` - Fibonacci sequence
- `prime [n]` - Prime numbers

### String Operations
- `echo <text>` - Print text
- `upper`, `lower`, `capitalize`, `title` - Case conversion
- `reverse`, `length`, `wordcount` - Text analysis
- `replace`, `split`, `join`, `substr` - Text manipulation
- `base64encode`, `base64decode` - Base64 encoding
- `urlencode`, `urldecode` - URL encoding

### Encoding
- `hex`, `unhex` - Hexadecimal
- `binary`, `unbinary` - Binary
- `rot13` - ROT13 cipher
- `morse`, `unmorse` - Morse code
- `ascii`, `fromascii` - ASCII codes

### Date & Time
- `date`, `time`, `now` - Current date/time
- `timestamp`, `fromtimestamp` - Unix timestamps
- `calendar [month] [year]` - Show calendar
- `countdown <date>` - Countdown to date

### Variables
- `set <name> <value>` - Set variable
- `get <name>` - Get variable
- `vars` - List all variables
- `export`, `import` - Export/import variables

### ASCII Art & Graphics
- `art <url> [width]` - Generate ASCII art from image
- `box <text>` - Draw box around text
- `banner <text>` - Create text banner
- `tree [height]` - Draw tree
- `heart`, `star`, `smiley` - Draw shapes
- `progress <percent>` - Progress bar

### Games
- `rps <rock|paper|scissors>` - Rock Paper Scissors
- `guess` - Number guessing game
- `hangman` - Hangman game
- `slots` - Slot machine
- `magic8ball <question>` - Magic 8 ball

### Fun
- `fortune` - Get fortune
- `joke` - Tell a joke
- `quote` - Inspirational quote
- `cowsay <text>` - Cow says...
- `matrix` - Matrix effect

### Scripts
- `srt <url>` - Execute script from URL
- `wait <n> <ms|sec|min|hour>` - Wait/delay (in scripts)

## Script Format

Scripts are plain text files with one command per line:

```
# This is a comment
echo Starting script...
wait 1 sec
banner Hello
wait 500 ms
echo Script complete!
```

## Deployment on Render

1. Push this repository to GitHub
2. Create a new Web Service on Render
3. Connect your GitHub repository
4. Render will automatically detect the `render.yaml` configuration
5. Deploy!

Or manually configure:
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Environment**: Node

## Local Development

```bash
cd web-terminal
npm install
npm start
```

Then open http://localhost:3000 in your browser.

## Keyboard Shortcuts

- `Enter` - Execute command
- `↑/↓` - Navigate command history
- `Tab` - Auto-complete command
- `Ctrl+C` - Cancel current operation
- `Ctrl+L` - Clear screen

## License

MIT License