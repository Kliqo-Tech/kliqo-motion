use std::{ffi::OsString, path::Path};

use kliqo_library::{Library, LibraryError};

enum Command<'a> {
    List,
    Rename { id: i64, name: &'a str },
    Remove(i64),
    Import(&'a Path),
    Favorite { id: i64, favorite: bool },
}

fn usage() -> ! {
    eprintln!(
        "Uso: kliqo-library list <dados> | import <dados> <mídia> | favorite <dados> <id> <true|false> | rename <dados> <id> <nome> | remove <dados> <id>"
    );
    std::process::exit(2);
}

fn parse_id(id: &OsString) -> i64 {
    id.to_str()
        .and_then(|id| id.parse::<i64>().ok())
        .unwrap_or_else(|| usage())
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    let (root, command) = match args.as_slice() {
        [command, root] if command == "list" => (root, Command::List),
        [command, root, source] if command == "import" => {
            (root, Command::Import(Path::new(source)))
        }
        [command, root, id, value] if command == "favorite" => {
            let id = parse_id(id);
            let Some(favorite) = value.to_str().and_then(|value| value.parse::<bool>().ok()) else {
                usage();
            };
            (root, Command::Favorite { id, favorite })
        }
        [command, root, id, name] if command == "rename" => (
            root,
            Command::Rename {
                id: parse_id(id),
                name: name.to_str().unwrap_or_else(|| usage()),
            },
        ),
        [command, root, id] if command == "remove" => (root, Command::Remove(parse_id(id))),
        _ => usage(),
    };
    match execute(Path::new(root), command) {
        Ok(value) => serde_json::to_writer(std::io::stdout().lock(), &value)?,
        Err(error) => {
            eprintln!(
                "{}",
                serde_json::json!({ "code": error.code(), "message": error.message() })
            );
            std::process::exit(1);
        }
    }
    Ok(())
}

fn execute(root: &Path, command: Command<'_>) -> Result<serde_json::Value, LibraryError> {
    let mut library = Library::open(root)?;
    let json = match command {
        Command::List => serde_json::to_value(library.list()?),
        Command::Rename { id, name } => serde_json::to_value(library.rename(id, name)?),
        Command::Remove(id) => serde_json::to_value(library.remove(id)?),
        Command::Import(source) => serde_json::to_value(library.import(source)?),
        Command::Favorite { id, favorite } => {
            serde_json::to_value(library.set_favorite(id, favorite)?)
        }
    };
    json.map_err(|error| LibraryError::Io(std::io::Error::other(error)))
}
