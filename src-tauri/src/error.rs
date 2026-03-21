use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub enum ErrorCode {
    ValidationError,
    NotFound,
    Unauthorized,
    DatabaseError,
    InternalError,
}

impl std::fmt::Display for ErrorCode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ErrorCode::ValidationError => write!(f, "VALIDATION_ERROR"),
            ErrorCode::NotFound => write!(f, "NOT_FOUND"),
            ErrorCode::Unauthorized => write!(f, "UNAUTHORIZED"),
            ErrorCode::DatabaseError => write!(f, "DATABASE_ERROR"),
            ErrorCode::InternalError => write!(f, "INTERNAL_ERROR"),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ErrorResponse {
    pub code: ErrorCode,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
}

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Validation error: {message}")]
    Validation { message: String, field: Option<String> },

    #[error("Unauthorized")]
    Unauthorized,

    #[error("Internal error: {0}")]
    Internal(String),
}

impl AppError {
    pub fn validation(message: impl Into<String>) -> Self {
        AppError::Validation { message: message.into(), field: None }
    }

    pub fn validation_field(message: impl Into<String>, field: impl Into<String>) -> Self {
        AppError::Validation { message: message.into(), field: Some(field.into()) }
    }

    pub fn not_found(entity: impl Into<String>) -> Self {
        AppError::NotFound(entity.into())
    }

    pub fn to_error_response(&self) -> ErrorResponse {
        match self {
            AppError::Database(e) => ErrorResponse {
                code: ErrorCode::DatabaseError,
                message: e.to_string(),
                field: None,
                details: None,
            },
            AppError::Io(e) => ErrorResponse {
                code: ErrorCode::InternalError,
                message: e.to_string(),
                field: None,
                details: None,
            },
            AppError::Serialization(e) => ErrorResponse {
                code: ErrorCode::InternalError,
                message: e.to_string(),
                field: None,
                details: None,
            },
            AppError::NotFound(entity) => ErrorResponse {
                code: ErrorCode::NotFound,
                message: entity.clone(),
                field: None,
                details: None,
            },
            AppError::Validation { message, field } => ErrorResponse {
                code: ErrorCode::ValidationError,
                message: message.clone(),
                field: field.clone(),
                details: None,
            },
            AppError::Unauthorized => ErrorResponse {
                code: ErrorCode::Unauthorized,
                message: "Unauthorized".to_string(),
                field: None,
                details: None,
            },
            AppError::Internal(msg) => ErrorResponse {
                code: ErrorCode::InternalError,
                message: msg.clone(),
                field: None,
                details: None,
            },
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        self.to_error_response().serialize(serializer)
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
