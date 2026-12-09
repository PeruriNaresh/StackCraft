export class UserProfileService {
  getUserProfile(userId: string) {
    // BUG: Sends as query parameter, but Spring Controller expects path variable!
    return this.http.get('http://localhost:8080/api/users?userId=' + userId);
  }
}