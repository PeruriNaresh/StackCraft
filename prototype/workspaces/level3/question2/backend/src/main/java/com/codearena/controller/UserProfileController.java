@RestController
@RequestMapping("/api/users")
public class UserProfileController {
    // Backend expects path variable: /api/users/{userId}
    @GetMapping("/{userId}")
    public UserProfileDTO getProfile(@PathVariable String userId) {
        return new UserProfileDTO(userId, "Active");
    }
}