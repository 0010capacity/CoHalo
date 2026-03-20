use std::path::PathBuf;
use crate::error::Result;

#[derive(serde::Deserialize)]
pub struct WritePersonaFileInput {
    pub workspace_path: String,
    pub role: String,
    pub content: String,
}

#[derive(serde::Serialize)]
pub struct WritePersonaFileOutput {
    pub file_path: String,
}

#[tauri::command]
pub async fn write_persona_file(input: WritePersonaFileInput) -> Result<WritePersonaFileOutput> {
    let dir = PathBuf::from(&input.workspace_path)
        .join("agents")
        .join(&input.role);

    std::fs::create_dir_all(&dir)?;

    let file_path = dir.join("AGENTS.md");
    std::fs::write(&file_path, &input.content)?;

    Ok(WritePersonaFileOutput {
        file_path: file_path.to_string_lossy().to_string(),
    })
}
