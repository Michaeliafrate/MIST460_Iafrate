from fastapi import HTTPException
from get_db_connection import get_db_connection

def authenticate_user(email: str, password: str):
    conn = get_db_connection()
    cursor = conn.cursor(as_dict=True)

    try:
        cursor.execute(
            """
            select AppUserID, FirstName, LastName, UserRole
            from AppUser
            where Email = %s
              and PasswordHash = convert(VARBINARY(256), cast(%s as NVARCHAR(100)))
            """,
            (email, password),
        )
        row = cursor.fetchone()
    finally:
        cursor.close()
        conn.close()

    if row is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return {
        "status_message": "User authenticated successfully.",
        "data": {
            "AppUserID": row["AppUserID"],
            "FirstName": row["FirstName"],
            "LastName": row["LastName"],
            "AppUserRole": row["UserRole"],
        },
    }
