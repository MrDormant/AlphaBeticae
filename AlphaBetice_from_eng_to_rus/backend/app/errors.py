from fastapi import HTTPException


class ApiError(HTTPException):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(status_code=status_code, detail=message)
        self.code = code


ERROR_TEXT = {
    "password_short": "Password must be at least 6 characters.",
    "password_long": "That password is too long.",
    "login_invalid": "Use 3 to 32 characters: letters, digits, dot, hyphen, or underscore.",
    "missing_fields": "Enter a login and a password.",
    "bad_payload": "Those fields are not in the right format.",
    "bad_credentials": "Wrong login or password.",
    "register_failed": "Could not register. Choose another login or sign in.",
    "rate_limited": "Too many attempts. Wait ten minutes.",
    "need_login": "Sign in to continue.",
    "session_expired": "Your session expired. Sign in again.",
    "payload_too_large": "That progress is too large to save.",
}
