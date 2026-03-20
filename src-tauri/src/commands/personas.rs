use std::path::{Path, PathBuf};
use crate::error::{AppError, Result};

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

/// Validates that a path component is safe (no path traversal)
fn validate_path_component(component: &str, name: &str) -> Result<()> {
    if component.is_empty() {
        return Err(AppError::Validation(format!("{} cannot be empty", name)));
    }
    if component.contains("..") {
        return Err(AppError::Validation(format!("{} contains invalid path sequence", name)));
    }
    if component.contains('/') || component.contains('\\') {
        return Err(AppError::Validation(format!("{} contains invalid path separators", name)));
    }
    if Path::new(component).is_absolute() {
        return Err(AppError::Validation(format!("{} cannot be an absolute path", name)));
    }
    Ok(())
}

/// Validates that the final path is within the workspace
fn validate_path_within_workspace(workspace: &Path, final_path: &Path) -> Result<()> {
    let canonical_workspace = workspace.canonicalize()
        .map_err(|e| AppError::Internal(format!("Failed to canonicalize workspace: {}", e)))?;

    let canonical_final = final_path.canonicalize()
        .map_err(|e| AppError::Internal(format!("Failed to canonicalize final path: {}", e)))?;

    if !canonical_final.starts_with(&canonical_workspace) {
        return Err(AppError::Validation("Final path is outside workspace".to_string()));
    }
    Ok(())
}

#[tauri::command]
pub async fn write_persona_file(input: WritePersonaFileInput) -> Result<WritePersonaFileOutput> {
    // Validate inputs for path traversal
    validate_path_component(&input.role, "role")?;

    let workspace = PathBuf::from(&input.workspace_path);

    // Ensure workspace exists and is a directory
    if !workspace.exists() || !workspace.is_dir() {
        return Err(AppError::Validation("Workspace path does not exist or is not a directory".to_string()));
    }

    let dir = workspace.join("agents").join(&input.role);

    // Create directory
    std::fs::create_dir_all(&dir)
        .map_err(|e| AppError::Internal(format!("Failed to create directory: {}", e)))?;

    let file_path = dir.join("AGENTS.md");

    // Validate the final path is within workspace
    if file_path.exists() {
        validate_path_within_workspace(&workspace, &file_path)?;
    }

    // Write file
    std::fs::write(&file_path, &input.content)
        .map_err(|e| AppError::Internal(format!("Failed to write file: {}", e)))?;

    Ok(WritePersonaFileOutput {
        file_path: file_path.to_string_lossy().to_string(),
    })
}
