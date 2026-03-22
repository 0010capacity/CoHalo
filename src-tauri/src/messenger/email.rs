use log::{info, error};

/// Email configuration for SMTP sending
#[derive(Debug, Clone)]
pub struct EmailConfig {
    pub smtp_host: String,
    pub smtp_port: u16,
    pub smtp_username: String,
    pub smtp_password: String,
    pub from_address: String,
    pub use_tls: bool,
}

impl Default for EmailConfig {
    fn default() -> Self {
        Self {
            smtp_host: "localhost".to_string(),
            smtp_port: 587,
            smtp_username: String::new(),
            smtp_password: String::new(),
            from_address: "noreply@example.com".to_string(),
            use_tls: true,
        }
    }
}

/// Send an email via SMTP
pub fn send_message(
    config: &EmailConfig,
    to_address: &str,
    subject: &str,
    body: &str,
) -> Result<(), String> {
    use lettre::message::{Mailbox, MessageBuilder};
    use lettre::transport::smtp::SmtpTransport;
    use lettre::transport::smtp::authentication::Credentials;
    use lettre::Transport;

    // Build the email message
    let email = MessageBuilder::new()
        .from(
            config
                .from_address
                .parse::<Mailbox>()
                .map_err(|e| format!("Invalid from address: {}", e))?,
        )
        .to(
            to_address
                .parse::<Mailbox>()
                .map_err(|e| format!("Invalid to address: {}", e))?,
        )
        .subject(subject)
        .body(body.to_string())
        .map_err(|e| format!("Failed to build email: {}", e))?;

    // Create SMTP transport with credentials
    let creds = Credentials::new(
        config.smtp_username.clone(),
        config.smtp_password.clone(),
    );

    // Build the mailer based on TLS setting
    let mailer: SmtpTransport = if config.use_tls {
        SmtpTransport::starttls_relay(&config.smtp_host)
            .map_err(|e| format!("Failed to create SMTP relay: {}", e))?
            .port(config.smtp_port)
            .credentials(creds)
            .build()
    } else {
        SmtpTransport::relay(&config.smtp_host)
            .map_err(|e| format!("Failed to create SMTP relay: {}", e))?
            .port(config.smtp_port)
            .credentials(creds)
            .build()
    };

    // Send the email
    match mailer.send(&email) {
        Ok(_) => {
            info!("Email sent successfully to {}", to_address);
            Ok(())
        }
        Err(e) => {
            error!("Failed to send email to {}: {}", to_address, e);
            Err(format!("Failed to send email: {}", e))
        }
    }
}
