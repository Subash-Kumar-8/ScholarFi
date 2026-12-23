// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ScholarFiSignup
/// @notice Legacy profile contract kept for source parity. The production app
///         uses ScholarFiRegistry plus the off-chain API, so this contract is
///         NOT part of the production registration flow.
/// @dev WARNING: PUBLIC PERSONAL DATA — the `name` and `email` fields are
///      stored in public contract storage (`users` mapping) AND emitted in the
///      public `AccountCreated` event. Anyone can read them on-chain forever.
///      NEVER put real names, real email addresses, or any other personal
///      information in this contract; use dummy/test values only.
contract ScholarFiSignup {
    struct User {
        string name;
        string email;
        bool termsAccepted;
        bool exists;
    }

    mapping(address => User) public users;

    event AccountCreated(address indexed user, string name, string email);

    function createAccount(string calldata _name, string calldata _email, bool _termsAccepted) external {
        require(bytes(_name).length > 0, "ScholarFiSignup: name required");
        require(_termsAccepted, "ScholarFiSignup: terms required");

        User storage user = users[msg.sender];
        user.name = _name;
        user.email = _email;
        user.termsAccepted = _termsAccepted;
        user.exists = true;

        emit AccountCreated(msg.sender, _name, _email);
    }

    function isRegistered(address user) external view returns (bool) {
        return users[user].exists;
    }
}
