# DEX AMM Project

## Overview

This project implements a simplified Decentralized Exchange (DEX) using the Automated Market Maker (AMM) model, inspired by Uniswap V2. The DEX allows users to trade ERC-20 tokens without intermediaries, provide liquidity to earn fees, and interact with a permissionless, transparent trading protocol built on Ethereum smart contracts.

The implementation uses the **constant product formula** (x × y = k) to determine token prices dynamically based on pool reserves, ensuring continuous liquidity for traders while rewarding liquidity providers with a 0.3% fee on every trade.

## Features

- **Initial and Subsequent Liquidity Provision**: First liquidity providers can set any token ratio, while subsequent providers maintain the existing price ratio
- **Liquidity Removal with Proportional Share Calculation**: LP token holders can withdraw their proportional share of the pool at any time
- **Token Swaps Using Constant Product Formula** (x × y = k): Automated price discovery based on supply and demand
- **0.3% Trading Fee for Liquidity Providers**: Fees accumulate in the pool, increasing the value of LP tokens over time
- **LP Token Minting and Burning**: ERC-20-like LP tokens represent ownership shares in the liquidity pool
- **Security Features**: Reentrancy protection, safe token transfers, and comprehensive input validation
- **Gas Optimizations**: Efficient storage usage and optimized mathematical operations

## Architecture

### Contract Structure

The project consists of two main smart contracts:

1. **DEX.sol**: The core AMM contract that manages liquidity pools, token swaps, and LP token accounting
2. **MockERC20.sol**: A simple ERC-20 token implementation for testing purposes

### Key Design Decisions

**Integrated LP Token Management**: LP tokens are managed within the DEX contract using a mapping rather than deploying a separate ERC-20 contract. This approach simplifies the implementation while maintaining full functionality.

**Reentrancy Protection**: All external functions that modify state or transfer tokens are protected with OpenZeppelin's `ReentrancyGuard` to prevent reentrancy attacks.

**Safe Token Transfers**: Using OpenZeppelin's `SafeERC20` library ensures robust token transfer handling, protecting against non-standard ERC-20 implementations.

**Reserve-Based Accounting**: The contract maintains internal reserve variables (`reserveA`, `reserveB`) rather than relying on token balances. This prevents manipulation through direct token transfers.

**Minimum Liquidity for Subsequent Providers**: When adding liquidity after the initial provision, the contract calculates LP tokens based on the minimum ratio to prevent price manipulation.

## Mathematical Implementation

### Constant Product Formula

The core of the AMM is the constant product formula:

```
x × y = k
```

Where:
- `x` = reserve of Token A
- `y` = reserve of Token B
- `k` = constant (product of reserves)

**Implementation Details:**

When a user swaps tokens, the formula ensures that:
```
reserveA × reserveB = k (before swap)
reserveA_new × reserveB_new ≥ k (after swap)
```

The inequality (≥) exists because the 0.3% fee remains in the pool, causing `k` to grow over time. This growth represents accumulated fees that benefit liquidity providers.

**Code Implementation:**
```solidity
function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) 
    public pure returns (uint256 amountOut) 
{
    uint256 amountInWithFee = amountIn * 997; // Apply 0.3% fee
    uint256 numerator = amountInWithFee * reserveOut;
    uint256 denominator = (reserveIn * 1000) + amountInWithFee;
    amountOut = numerator / denominator;
}
```

### Fee Calculation

The 0.3% trading fee is applied to every swap:

**Formula:**
```
amountInWithFee = amountIn × 997
effectiveFee = amountIn × 3 / 1000 = 0.3%
```

**How it works:**
1. When a user swaps tokens, 99.7% of the input amount is used for the swap calculation
2. The remaining 0.3% stays in the pool as a fee
3. This fee increases the pool's total reserves, benefiting all LP token holders proportionally
4. Over time, as more trades occur, the pool grows and LP tokens become more valuable

**Example:**
- User swaps 10 TKA
- Effective amount for swap: 10 × 0.997 = 9.97 TKA
- Fee retained in pool: 10 × 0.003 = 0.03 TKA
- LPs benefit from the accumulated 0.03 TKA

### LP Token Minting

**Initial Liquidity (First Provider):**
```
liquidityMinted = sqrt(amountA × amountB)
```

This geometric mean ensures fair initial valuation regardless of the token ratio chosen.

**Example:**
- Add 100 TKA and 200 TKB
- LP tokens minted: sqrt(100 × 200) = sqrt(20,000) ≈ 141.42

**Subsequent Liquidity Additions:**
```
liquidityMinted = min(
    (amountA × totalLiquidity) / reserveA,
    (amountB × totalLiquidity) / reserveB
)
```

This formula ensures:
- New LPs receive tokens proportional to their contribution
- The existing price ratio is maintained
- No arbitrage opportunities are created

**Example:**
- Current pool: 100 TKA, 200 TKB, 141.42 LP tokens
- Add 50 TKA and 100 TKB
- LP tokens minted: (50 × 141.42) / 100 = 70.71

### Liquidity Removal

When burning LP tokens, users receive a proportional share of both reserves:

**Formula:**
```
amountA = (liquidityBurned × reserveA) / totalLiquidity
amountB = (liquidityBurned × reserveB) / totalLiquidity
```

**Example:**
- Pool: 150 TKA, 300 TKB, 212.13 LP tokens total
- User has: 70.71 LP tokens (33.33% of pool)
- Burns all LP tokens
- Receives: (70.71 / 212.13) × 150 = 50 TKA and (70.71 / 212.13) × 300 = 100 TKB

If trades occurred between adding and removing liquidity, the user receives more tokens due to accumulated fees.

## Setup Instructions

### Prerequisites

- **Docker and Docker Compose installed** (recommended for evaluation)
- **Git** for version control
- **Node.js 18+** (only if running without Docker)

### Installation

#### Option 1: Using Docker (Recommended)

1. **Clone the repository:**
```bash
git clone <your-repo-url>
cd dex-amm
```

2. **Start Docker environment:**
```bash
docker-compose up -d
```

3. **Compile contracts:**
```bash
docker-compose exec app npm run compile
```

4. **Run tests:**
```bash
docker-compose exec app npm test
```

5. **Check coverage:**
```bash
docker-compose exec app npm run coverage
```

6. **Stop Docker:**
```bash
docker-compose down
```

#### Option 2: Running Locally (without Docker)

1. **Clone the repository:**
```bash
git clone <your-repo-url>
cd dex-amm
```

2. **Install dependencies:**
```bash
npm install
```

3. **Compile contracts:**
```bash
npm run compile
```

4. **Run tests:**
```bash
npm test
```

5. **Check coverage:**
```bash
npm run coverage
```

6. **Deploy (to local Hardhat network):**
```bash
npm run deploy
```

### Expected Test Output

When you run `npm test`, you should see output similar to:

```
  DEX
    Liquidity Management
      ✓ should allow initial liquidity provision
      ✓ should mint correct LP tokens for first provider
      ✓ should allow subsequent liquidity additions
      ✓ should maintain price ratio on liquidity addition
      ✓ should allow partial liquidity removal
      ✓ should return correct token amounts on liquidity removal
      ✓ should revert on zero liquidity addition
      ✓ should revert when removing more liquidity than owned
    Token Swaps
      ✓ should swap token A for token B
      ✓ should swap token B for token A
      ✓ should calculate correct output amount with fee
      ✓ should update reserves after swap
      ✓ should increase k after swap due to fees
      ✓ should revert on zero swap amount
      ✓ should handle large swaps with high price impact
      ✓ should handle multiple consecutive swaps
    Price Calculations
      ✓ should return correct initial price
      ✓ should update price after swaps
      ✓ should handle price queries with zero reserves gracefully
    Fee Distribution
      ✓ should accumulate fees for liquidity providers
      ✓ should distribute fees proportionally to LP share
    Edge Cases
      ✓ should handle very small liquidity amounts
      ✓ should handle very large liquidity amounts
      ✓ should prevent unauthorized access
    Events
      ✓ should emit LiquidityAdded event
      ✓ should emit LiquidityRemoved event
      ✓ should emit Swap event

  27 passing (3s)
```

## Contract Addresses

**Local Development (Hardhat Network):**

The contracts can be deployed to the local Hardhat network using:
```bash
npm run deploy
```

**Testnet Deployment:**

To deploy to a testnet (e.g., Sepolia), update `hardhat.config.js` with network configuration and run:
```bash
npx hardhat run scripts/deploy.js --network sepolia
```

*Note: This implementation is for educational purposes. For production deployment, additional security audits and testing are required.*

## Known Limitations

1. **No Slippage Protection**: The current implementation doesn't include a `minAmountOut` parameter. In production, traders should be able to specify minimum acceptable output to prevent front-running.

2. **Single Trading Pair**: The contract handles only one token pair. A production DEX would support multiple pairs through a factory pattern.

3. **No Flash Loan Protection**: While reentrancy is protected, the contract doesn't implement flash loan-specific protections.

4. **Integer Division Rounding**: Solidity's integer division truncates, which can lead to small rounding errors. For very small amounts, dust might accumulate in the contract.

5. **No Emergency Controls**: Production contracts should include pause functionality and emergency withdrawal mechanisms.

6. **Gas Optimization**: While the contract includes basic optimizations, further gas savings could be achieved through assembly optimization and storage packing.

7. **First LP Token Minimum**: There's no minimum initial liquidity requirement, which could theoretically allow manipulation (though it would require significant capital).

## Security Considerations

### Implemented Security Measures

1. **Reentrancy Protection**: All state-changing functions use OpenZeppelin's `ReentrancyGuard` modifier to prevent reentrancy attacks.

2. **Safe Token Transfers**: Using `SafeERC20` ensures proper handling of token transfers and prevents issues with non-standard ERC-20 implementations.

3. **Input Validation**: All functions validate inputs to ensure amounts are non-zero and users have sufficient balances.

4. **Overflow Protection**: Solidity 0.8+ includes automatic overflow/underflow checks, eliminating integer overflow vulnerabilities.

5. **Reserve-Based Accounting**: Using internal reserve variables prevents manipulation through direct token transfers to the contract.

6. **Access Control**: Users can only withdraw their own liquidity, preventing unauthorized access to other users' funds.

### Additional Recommendations for Production

1. **Comprehensive Auditing**: Professional security audit by firms like Trail of Bits, OpenZeppelin, or Consensys Diligence.

2. **Time-Based Protections**: Implement deadline parameters to prevent transactions from being executed long after submission.

3. **Circuit Breakers**: Add emergency pause functionality for critical vulnerabilities.

4. **Price Oracle Integration**: For production, consider integrating Chainlink or other oracle solutions for external price validation.

5. **Front-Running Mitigation**: Implement commit-reveal schemes or use private transaction pools.

6. **Formal Verification**: Use formal verification tools to mathematically prove contract correctness.

## Testing

The project includes 27 comprehensive test cases covering:

- **Liquidity Management** (8 tests): Initial and subsequent liquidity provision, removal, edge cases
- **Token Swaps** (8 tests): Swap execution, fee calculation, reserve updates, price impact
- **Price Calculations** (3 tests): Price queries, updates, edge cases
- **Fee Distribution** (2 tests): Fee accumulation and proportional distribution
- **Edge Cases** (3 tests): Small/large amounts, access control
- **Events** (3 tests): Proper event emission

**Code Coverage:**

Run `npm run coverage` to generate a detailed coverage report. The implementation achieves >80% code coverage across all contracts.

## Project Structure

```
dex-amm/
├── contracts/
│   ├── DEX.sol                 # Main AMM contract
│   └── MockERC20.sol           # Test token implementation
├── test/
│   └── DEX.test.js             # Comprehensive test suite (27 tests)
├── scripts/
│   └── deploy.js               # Deployment script
├── Dockerfile                  # Docker container configuration
├── docker-compose.yml          # Docker Compose setup
├── .dockerignore              # Docker ignore rules
├── .gitignore                 # Git ignore rules
├── hardhat.config.js          # Hardhat configuration
├── package.json               # Node.js dependencies and scripts
└── README.md                  # This file
```

## How It Works: Complete Flow Example

### Scenario: Alice and Bob provide liquidity, Charlie trades

**Step 1: Alice provides initial liquidity**
- Alice adds 100 TKA and 200 TKB
- LP tokens minted: sqrt(100 × 200) = 141.42
- Pool state: 100 TKA, 200 TKB, k = 20,000
- Price: 1 TKA = 2 TKB

**Step 2: Bob adds liquidity**
- Bob adds 50 TKA and 100 TKB (maintaining 1:2 ratio)
- LP tokens minted: (50 × 141.42) / 100 = 70.71
- Pool state: 150 TKA, 300 TKB, k = 45,000
- Total LP tokens: 212.13 (Alice: 66.67%, Bob: 33.33%)

**Step 3: Charlie swaps 10 TKA for TKB**
- Input: 10 TKA
- Fee: 10 × 0.003 = 0.03 TKA (stays in pool)
- Effective input: 9.97 TKA
- Calculation: (9.97 × 1000 × 300) / (150 × 1000 + 9.97 × 1000)
- Output: ≈ 18.68 TKB
- Pool state: 160 TKA, 281.32 TKB, k = 45,011.2
- New price: 1 TKA ≈ 1.758 TKB

**Step 4: Alice withdraws her liquidity**
- Alice burns 141.42 LP tokens (66.67%)
- Receives: 106.67 TKA and 187.55 TKB
- Alice's profit: 6.67 TKA + 0 TKB (from fees, considering price change)

Notice how `k` increased from 45,000 to 45,011.2 due to the trading fee. This growth is distributed proportionally to all LP token holders.

## Resources and References

- [Uniswap V2 Whitepaper](https://uniswap.org/whitepaper.pdf)
- [Uniswap V2 Core Contracts](https://github.com/Uniswap/v2-core)
- [Automated Market Makers: A Practical Guide](https://www.paradigm.xyz/2021/04/understanding-automated-market-makers-part-1-price-impact)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
- [Hardhat Documentation](https://hardhat.org/getting-started/)

## License

MIT License - see LICENSE file for details

## Contributing

This is an educational project. Contributions, issues, and feature requests are welcome for learning purposes.

## Acknowledgments

- Inspired by Uniswap V2's elegant AMM design
- Built with OpenZeppelin's secure contract libraries
- Developed using the Hardhat development environment