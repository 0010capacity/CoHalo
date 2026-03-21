use crate::error::{AppError, Result};

/// Validates that a required string is non-empty after trimming.
pub fn validate_required_string(value: &str, field: &str) -> Result<()> {
    if value.trim().is_empty() {
        return Err(AppError::validation_field(
            format!("{} is required", field),
            field,
        ));
    }
    Ok(())
}

/// Validates that an ID looks like a UUID (basic format check).
pub fn validate_id_format(id: &str, entity_type: &str) -> Result<()> {
    if id.trim().is_empty() {
        return Err(AppError::validation_field(
            format!("{} ID is required", entity_type),
            "id",
        ));
    }
    // UUID format: 8-4-4-4-12 hex chars
    let parts: Vec<&str> = id.split('-').collect();
    if parts.len() != 5
        || parts[0].len() != 8
        || parts[1].len() != 4
        || parts[2].len() != 4
        || parts[3].len() != 4
        || parts[4].len() != 12
    {
        return Err(AppError::validation_field(
            format!("Invalid {} ID format", entity_type),
            "id",
        ));
    }
    if !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err(AppError::validation_field(
            format!("Invalid {} ID format", entity_type),
            "id",
        ));
    }
    Ok(())
}

/// Validates an optional string - if present, must be non-empty after trimming.
pub fn validate_optional_string(value: Option<&String>, field: &str) -> Result<()> {
    if let Some(v) = value {
        if v.trim().is_empty() {
            return Err(AppError::validation_field(
                format!("{} must not be blank", field),
                field,
            ));
        }
    }
    Ok(())
}

/// Validates that a percentage is in range 0..=100.
pub fn validate_percent(value: i32, field: &str) -> Result<()> {
    if value < 0 || value > 100 {
        return Err(AppError::validation_field(
            format!("{} must be between 0 and 100", field),
            field,
        ));
    }
    Ok(())
}
