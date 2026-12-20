// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ScholarFiRegistry
/// @notice On-chain registration flag for wallets. Names and emails stay off-chain.
contract ScholarFiRegistry {
    mapping(address => bool) private registered;

    event UserRegistered(address user);

    /// @notice Register the caller. Safe to call again (for a profile update).
    function register() external {
        if (!registered[msg.sender]) {
            registered[msg.sender] = true;
            emit UserRegistered(msg.sender);
        }
    }

    function isUserRegistered(address user) external view returns (bool) {
        return registered[user];
    }
}
