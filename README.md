# Duplicate Remover

This project is designed to remove duplicate entries from a dataset.

## Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd Duplicate Remover
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

## Usage

Run the script using Node.js:
```bash
node duplicate_remover.js
```

## Sample Input

The input should be a JSONL file where each line is a JSON object. For example:
```json
{"id": 1, "name": "John Doe"}
{"id": 2, "name": "Jane Doe"}
{"id": 1, "name": "John Doe"}
```

## Sample Output

The output will be a JSONL file with duplicates removed:
```json
{"id": 1, "name": "John Doe"}
{"id": 2, "name": "Jane Doe"}
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
